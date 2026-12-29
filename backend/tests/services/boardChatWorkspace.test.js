import {
  buildRoomMessageQuery,
  findMentionedParticipants,
  isRoomMutedFor,
  mentionsName,
  sendBoardChatPushes,
  toMyRoomView,
} from "../../src/services/boardChatWorkspace.js";
import { sendChatWebPushes } from "../../src/services/webPush.js";

jest.mock("../../src/services/webPush.js", () => ({
  sendChatWebPushes: jest.fn(),
}));

describe("buildRoomMessageQuery", () => {
  it("keeps the plain room query and paging", () => {
    const before = "2026-12-01T00:00:00.000Z";
    expect(buildRoomMessageQuery("r1", { before })).toEqual({
      room: "r1",
      threadParent: null,
      createdAt: { $lt: new Date(before) },
    });
    expect(buildRoomMessageQuery("r1", { q: "   " })).toEqual({ room: "r1", threadParent: null });
  });

  it("searches text messages with the words escaped", () => {
    const query = buildRoomMessageQuery("r1", { q: " 회의(3시) " });
    expect(query.content).toEqual({ $regex: "회의\\(3시\\)", $options: "i" });
    expect(query.isDeleted).toEqual({ $ne: true });
    expect(query.messageType).toBe("text");
    expect("threadParent" in query).toBe(false); // 찾기는 스레드 답글도(#2588)
  });
});

describe("mentions", () => {
  it("matches @name only as a whole name", () => {
    expect(mentionsName("@김하늘 확인 부탁해요", "김하늘")).toBe(true);
    expect(mentionsName("@김하늘님 확인", "김하늘")).toBe(true);
    expect(mentionsName("회의 끝 @김하늘", "김하늘")).toBe(true);
    expect(mentionsName("@김하늘별 확인", "김하늘")).toBe(false);
    expect(mentionsName("김하늘 확인", "김하늘")).toBe(false);
  });

  it("finds mentioned participants but not the sender", () => {
    const participants = [
      { user: "a", userName: "김하늘" },
      { user: "b", userName: "이바다" },
      { user: "c", userName: "박산" },
    ];
    const found = findMentionedParticipants(
      "@김하늘 @이바다 자료 올렸어요",
      participants,
      "b"
    );
    expect(found.map((p) => p.user)).toEqual(["a"]);
  });
});

describe("room mute", () => {
  const room = {
    _id: "r1",
    isGeneral: true,
    participants: [
      { user: "a", userName: "김하늘", isMuted: true },
      { user: "b", userName: "이바다", isMuted: false },
      { user: "c", userName: "박산" },
    ],
  };

  it("shows only my own mute setting", () => {
    expect(isRoomMutedFor(room, "a")).toBe(true);
    expect(isRoomMutedFor(room, "c")).toBe(false);
    const mine = toMyRoomView(room, "a");
    expect(mine.isMuted).toBe(true);
    expect(mine.participants.some((p) => "isMuted" in p)).toBe(false);
    expect(toMyRoomView(room, "b").isMuted).toBe(false);
  });

  it("skips pushes to muted people unless they are mentioned", () => {
    sendChatWebPushes.mockResolvedValue(undefined);
    const recipients = [
      { user: "a", userId: "a", isMuted: true },
      { user: "b", userId: "b", isMuted: false },
    ];
    const args = {
      academyId: "ac",
      board: { _id: "bd", name: "개발팀" },
      room,
      sender: { _id: "c", userName: "박산" },
      recipients,
      body: "안녕",
    };

    sendBoardChatPushes({ ...args, content: "안녕하세요" });
    expect(sendChatWebPushes).toHaveBeenCalledTimes(1);
    expect(sendChatWebPushes.mock.calls[0][0].recipients.map((r) => r.user)).toEqual(["b"]);

    sendChatWebPushes.mockClear();
    sendBoardChatPushes({ ...args, content: "@김하늘 확인해 주세요" });
    const sent = sendChatWebPushes.mock.calls.map((c) => c[0].recipients.map((r) => r.user));
    expect(sent).toEqual([["a"], ["b"]]);
  });
});
