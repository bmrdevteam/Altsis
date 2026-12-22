import { TMaterial } from "types/material";
import {
  appendMaterials,
  countLabel,
  formatDate,
  formatSize,
  kindOptions,
  materialQuery,
  sourceLabel,
  sourceLink,
  sourcePath,
} from "./materialView";

const item = (
  source: TMaterial["source"],
  extra: Partial<TMaterial> = {},
): TMaterial => ({
  id: "chat:1",
  kind: "file",
  name: "발표.pptx",
  date: "2026-12-17T00:00:00.000Z",
  person: "박하준",
  mine: false,
  source,
  ...extra,
});

const board = { scope: "board" as const, boardId: "b1" };
const room = { scope: "room" as const, roomId: "r1" };

describe("kindOptions", () => {
  it("offers no choice in a room, no Alter in a board, everything when wide", () => {
    expect(kindOptions(room, false)).toEqual([]);
    expect(kindOptions(board, false)).toEqual(["all", "response", "file"]);
    expect(kindOptions(room, true)).toEqual([
      "all",
      "response",
      "file",
      "alter",
    ]);
  });
});

describe("materialQuery", () => {
  it("asks for the home scope, or the whole school when wide", () => {
    expect(
      materialQuery({ home: board, wide: false, kind: "file", q: " 발표 " }),
    ).toEqual({
      scope: "board",
      board: "b1",
      kind: "file",
      q: "발표",
      before: undefined,
    });
    expect(
      materialQuery({
        home: room,
        wide: true,
        kind: "alter",
        q: "",
        schoolId: "s1",
        seasonId: "t1",
      }),
    ).toEqual({
      scope: "all",
      school: "s1",
      season: "t1",
      kind: "alter",
      q: undefined,
      before: undefined,
    });
  });

  it("drops a kind the scope does not offer", () => {
    expect(
      materialQuery({ home: board, wide: false, kind: "alter", q: "" }).kind,
    ).toBe("all");
    expect(
      materialQuery({ home: room, wide: false, kind: "response", q: "" }).kind,
    ).toBe("all");
  });
});

describe("sourceLabel", () => {
  const chat = item({
    type: "chat",
    place: "채팅",
    title: "2모둠",
    boardId: "b1",
    boardName: "2학년 국어",
    roomId: "r1",
  });
  const general = item({
    type: "chat",
    place: "채팅",
    title: "",
    boardId: "b1",
    boardName: "2학년 국어",
    roomId: "r1",
  });
  const direct = item({
    type: "chat",
    place: "채팅",
    title: "한유진",
    roomId: "r2",
  });

  it("names the place inside a board and the board when wide", () => {
    expect(sourceLabel(chat, false)).toBe("채팅 · 2모둠");
    expect(sourceLabel(chat, true)).toBe("2학년 국어 · 2모둠");
    expect(sourceLabel(general, false)).toBe("채팅");
    expect(sourceLabel(general, true)).toBe("2학년 국어 · 채팅");
    expect(sourceLabel(direct, true)).toBe("채팅 · 한유진");
  });
});

describe("sourcePath", () => {
  it("links to the post, the response row and the board chat room", () => {
    expect(
      sourcePath(
        item({
          type: "post",
          place: "문서",
          title: "안내",
          boardId: "b1",
          postId: "p1",
        }),
      ),
    ).toBe("/boards/b1/post/p1");
    expect(
      sourcePath(
        item({
          type: "form",
          place: "활동",
          title: "",
          boardId: "b1",
          formId: "f1",
          rowId: "w1",
        }),
      ),
    ).toBe("/boards/b1?sheet=f1&row=w1#활동");
    expect(
      sourcePath(
        item({
          type: "chat",
          place: "채팅",
          title: "",
          boardId: "b1",
          roomId: "r1",
        }),
      ),
    ).toBe("/boards/b1?boardChatRoom=r1#채팅");
  });

  it("has no screen for a chat outside boards or an Alter conversation", () => {
    expect(
      sourcePath(
        item({ type: "chat", place: "채팅", title: "한유진", roomId: "r2" }),
      ),
    ).toBeNull();
    expect(
      sourcePath(
        item({
          type: "alter",
          place: "Alter",
          title: "대화",
          conversationId: "c1",
        }),
      ),
    ).toBeNull();
  });
});

describe("sourceLink", () => {
  it("builds a full address under the academy and school prefix", () => {
    const response = item({
      type: "form",
      place: "활동",
      title: "",
      boardId: "b1",
      formId: "f1",
      rowId: "w1",
    });
    expect(sourceLink(response, "https://next.altsis.org", "/bmr/s1")).toBe(
      "https://next.altsis.org/bmr/s1/boards/b1?sheet=f1&row=w1#활동",
    );
  });

  it("has no address when the source has no screen", () => {
    const direct = item({
      type: "chat",
      place: "채팅",
      title: "한유진",
      roomId: "r2",
    });
    expect(sourceLink(direct, "https://next.altsis.org", "/bmr/s1")).toBeNull();
  });
});

describe("formatDate", () => {
  it("adds the time when asked, so same-named responses can be told apart", () => {
    const iso = "2026-12-22T00:41:00.000Z";
    expect(formatDate(iso)).toMatch(/2026/);
    expect(formatDate(iso)).not.toMatch(/:/);
    expect(formatDate(iso, true)).toMatch(/\d{1,2}:41/);
    expect(formatDate("not a date", true)).toBe("");
  });
});

describe("formatSize", () => {
  it("picks a readable unit and leaves a missing size empty", () => {
    expect(formatSize(undefined)).toBe("");
    expect(formatSize(0)).toBe("0 B");
    expect(formatSize(2048)).toBe("2.0 KB");
    expect(formatSize(5 * 1024 * 1024)).toBe("5.0 MB");
  });
});

describe("appendMaterials", () => {
  it("adds a page without repeating an id", () => {
    const a = item({ type: "alter", place: "Alter", title: "" }, { id: "a" });
    const b = item({ type: "alter", place: "Alter", title: "" }, { id: "b" });
    expect(appendMaterials([a], [a, b]).map((it) => it.id)).toEqual(["a", "b"]);
  });
});

describe("countLabel", () => {
  it("marks a count that has more to load", () => {
    expect(countLabel(5, false)).toBe("5");
    expect(countLabel(30, true)).toBe("30+");
    expect(countLabel(0, false)).toBe("0");
  });
});
