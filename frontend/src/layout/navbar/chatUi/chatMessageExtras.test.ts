import {
  canQuoteOrReact,
  countUnreadForMessage,
  formatQuotePrefix,
  formatQuotePreview,
  formatQuoteTime,
  splitQuoteContent,
  toggleReactionLocal,
  applyParticipantReadAt,
  applyMessageReactions,
  applyMessageEdit,
} from "./chatMessageExtras";
import { TChatMessage, TChatParticipant } from "types/chat";

describe("chatMessageExtras", () => {
  test("formatQuotePreview truncates and labels media", () => {
    expect(
      formatQuotePreview({ messageType: "image", content: "x" })
    ).toBe("[이미지]");
    expect(
      formatQuotePreview({
        messageType: "file",
        content: "x",
        attachment: { fileName: "a.pdf" },
      })
    ).toBe("[파일] a.pdf");
    const long = "가".repeat(100);
    const preview = formatQuotePreview({ messageType: "text", content: long });
    expect(preview.endsWith("…")).toBe(true);
    expect(preview.length).toBe(81);
  });

  test("formatQuotePrefix wraps sender and preview", () => {
    expect(
      formatQuotePrefix("홍길동", { messageType: "text", content: "안녕" })
    ).toBe("> 홍길동 : 안녕\n\n");
  });

  test("formatQuotePrefix includes time when createdAt is valid", () => {
    const prefix = formatQuotePrefix(
      "홍길동",
      { messageType: "text", content: "안녕" },
      "2026-08-19T05:35:00.000Z"
    );
    expect(prefix.startsWith("> 홍길동[")).toBe(true);
    expect(prefix.endsWith("] : 안녕\n\n")).toBe(true);
    expect(formatQuoteTime("2026-08-19T05:35:00.000Z")).toMatch(/^\d{2}:\d{2}$/); // 오전·오후 글자가 저장되면 영어 화면에도 그대로 보인다
    expect(formatQuoteTime("not-a-date")).toBe("");
  });

  test("splitQuoteContent separates leading quote lines", () => {
    expect(splitQuoteContent("그냥 메시지")).toEqual({
      quote: null,
      body: "그냥 메시지",
    });
    expect(splitQuoteContent("> 홍길동: 안녕\n\n확인했습니다")).toEqual({
      quote: "홍길동: 안녕",
      body: "확인했습니다",
    });
    expect(splitQuoteContent("")).toEqual({ quote: null, body: "" });
  });

  test("canQuoteOrReact rejects deleted and system", () => {
    expect(canQuoteOrReact({ isDeleted: true, messageType: "text" })).toBe(
      false
    );
    expect(canQuoteOrReact({ isDeleted: false, messageType: "system" })).toBe(
      false
    );
    expect(canQuoteOrReact({ isDeleted: false, messageType: "text" })).toBe(
      true
    );
  });

  test("toggleReactionLocal adds and removes the actor", () => {
    const actor = { user: "u1", userId: "id1", userName: "나" };
    const added = toggleReactionLocal(undefined, "👍", actor);
    expect(added).toEqual([
      { emoji: "👍", users: [actor] },
    ]);
    const removed = toggleReactionLocal(added, "👍", actor);
    expect(removed).toEqual([]);
    const other = toggleReactionLocal(added, "👍", {
      user: "u2",
      userId: "id2",
      userName: "너",
    });
    expect(other[0].users).toHaveLength(2);
  });

  test("countUnreadForMessage skips sender and counts missing lastReadAt", () => {
    const participants: TChatParticipant[] = [
      { user: "sender", userId: "s", userName: "나", joinedAt: "" },
      { user: "a", userId: "a", userName: "A", joinedAt: "" },
      {
        user: "b",
        userId: "b",
        userName: "B",
        joinedAt: "",
        lastReadAt: "2026-01-01T00:00:00.000Z",
      },
      {
        user: "c",
        userId: "c",
        userName: "C",
        joinedAt: "",
        lastReadAt: "2026-08-01T00:00:00.000Z",
      },
    ];
    const count = countUnreadForMessage(
      { sender: "sender", createdAt: "2026-06-01T00:00:00.000Z" },
      participants
    );
    expect(count).toBe(2);
    expect(
      countUnreadForMessage(
        { sender: "sender", createdAt: "2026-06-01T00:00:00.000Z" },
        [
          {
            user: "a",
            userId: "a",
            userName: "A",
            joinedAt: "",
            lastReadAt: "2026-08-01T00:00:00.000Z",
          },
        ]
      )
    ).toBe(0);
  });

  test("applyParticipantReadAt and applyMessageReactions patch lists", () => {
    const participants: TChatParticipant[] = [
      { user: "a", userId: "id-a", userName: "A", joinedAt: "" },
    ];
    expect(
      applyParticipantReadAt(participants, "id-a", "2026-08-01T00:00:00.000Z")[0]
        .lastReadAt
    ).toBe("2026-08-01T00:00:00.000Z");

    const messages = [
      { _id: "m1", reactions: [] },
      { _id: "m2", reactions: [] },
    ] as unknown as TChatMessage[];
    const next = applyMessageReactions(messages, "m1", [
      { emoji: "✅", users: [{ user: "a", userId: "a", userName: "A" }] },
    ]);
    expect(next[0].reactions?.[0].emoji).toBe("✅");
    expect(next[1].reactions).toEqual([]);
  });
});

describe("applyMessageEdit", () => {
  test("replaces only the edited message body and marks it edited", () => {
    const list = [
      { _id: "a", content: "회의는 3시" },
      { _id: "b", content: "그대로" },
    ] as TChatMessage[];
    const next = applyMessageEdit(list, "a", "회의는 4시", "2026-12-16T01:00:00Z");
    expect(next[0]).toMatchObject({
      content: "회의는 4시",
      isEdited: true,
      editedAt: "2026-12-16T01:00:00Z",
    });
    expect(next[1]).toBe(list[1]);
  });
});

test("답장에 답장하면 안의 인용 대신 답장 글을 인용하고, 주소 가운데서 자르지 않는다(#2585)", () => {
  expect(formatQuotePreview({ content: "> 김하늘[10:00] : 원래 글\n\n고마워요" })).toBe("고마워요");
  const long = `${"가".repeat(70)} https://example.com/very/long/path/that/goes/on`;
  const out = formatQuotePreview({ content: long });
  expect(out.endsWith("…")).toBe(true);
  expect(out.includes("https://")).toBe(false);
});

describe("shownLastMessage: 방 목록의 마지막 글 미리보기", () => {
  const i18n = require("i18n").default;
  const { shownLastMessage } = require("./chatMessageExtras");
  afterEach(() => i18n.changeLanguage("ko"));

  test("한국어 화면은 저장된 글 그대로, 지운 글은 대화 안과 같은 말로", () => {
    expect(shownLastMessage("삭제된 메시지")).toBe(i18n.t("boards:chat.deleted"));
    expect(shownLastMessage("안녕하세요")).toBe("안녕하세요");
    expect(shownLastMessage(undefined)).toBe("");
  });

  test("답장은 인용한 원문이 아니라 답장 글을 보인다", () => {
    expect(shownLastMessage("> 남구름[05:34] : 내일 몇 시예요?\n\n세 시예요")).toBe("세 시예요");
    expect(shownLastMessage("> 남구름[05:34] : 잘려서 답장이 없는 글")).toBe("> 남구름[05:34] : 잘려서 답장이 없는 글");
  });

  test("영어 화면은 지운 글 표시만 사전의 글로", async () => {
    await i18n.changeLanguage("en");
    expect(shownLastMessage("삭제된 메시지")).toBe("This message was deleted");
    expect(shownLastMessage("삭제된 메시지 맞나요?")).toBe("삭제된 메시지 맞나요?");
    expect(shownLastMessage("hello")).toBe("hello");
  });

  test("그림·파일 미리보기: 한국어는 그대로, 영어는 사전의 글(파일 이름은 그대로)", async () => {
    expect(shownLastMessage("[이미지]")).toBe("[이미지]");
    expect(shownLastMessage("[파일] 가정통신문.pdf")).toBe("[파일] 가정통신문.pdf");
    expect(i18n.t("common:msgr.previewImage")).toBe("[이미지]");
    expect(i18n.t("common:msgr.previewFile", { name: "a.pdf" })).toBe("[파일] a.pdf");
    await i18n.changeLanguage("en");
    expect(shownLastMessage("[이미지]")).toBe("[Image]");
    expect(shownLastMessage("[파일] 가정통신문.pdf")).toBe("[File] 가정통신문.pdf");
    expect(shownLastMessage("[파일]")).toBe("[File]");
    expect(shownLastMessage("[이미지] 보냈어요")).toBe("[이미지] 보냈어요");
  });
});
