import { TMaterial } from "types/material";
import {
  appendMaterials,
  countLabel,
  formatDate,
  formatSize,
  EMPTY_FILTER,
  KIND_OPTIONS,
  boardMaterialsPath,
  showsBoardName,
  materialQuery,
  locationParts,
  readFilter,
  writeFilter,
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

const main = { scope: "all" as const };
const room = { scope: "room" as const, roomId: "r1" };

describe("KIND_OPTIONS", () => {
  it("offers all files and each file type, and no responses", () => {
    expect(KIND_OPTIONS).toEqual([
      "all",
      "image",
      "pdf",
      "doc",
      "sheet",
      "slide",
      "other",
    ]);
  });
});

describe("materialQuery", () => {
  it("on the board main, reads everything or the one board picked", () => {
    const base = { home: main, wide: false, schoolId: "s1", seasonId: "t1" };
    expect(materialQuery({ ...base, kind: "pdf", q: " 발표 " })).toEqual({
      scope: "all",
      school: "s1",
      season: "t1",
      kind: "pdf",
      q: "발표",
      before: undefined,
    });
    expect(materialQuery({ ...base, board: "b1", kind: "all", q: "" })).toEqual(
      {
        scope: "board",
        board: "b1",
        kind: "all",
        q: undefined,
        before: undefined,
      },
    );
  });

  it("in a chat room, reads that room, or the whole school when wide", () => {
    expect(
      materialQuery({ home: room, wide: false, kind: "all", q: "" }),
    ).toMatchObject({ scope: "room", room: "r1" });
    expect(
      materialQuery({
        home: room,
        wide: true,
        kind: "image",
        q: "",
        schoolId: "s1",
        seasonId: "t1",
      }),
    ).toEqual({
      scope: "all",
      school: "s1",
      season: "t1",
      kind: "image",
      q: undefined,
      before: undefined,
    });
  });

  it("drops a kind the list does not offer", () => {
    expect(
      materialQuery({ home: room, wide: false, kind: "file", q: "" }).kind,
    ).toBe("all");
  });
});

describe("locationParts", () => {
  const chat = item({
    type: "chat",
    place: "채팅",
    title: "2모둠",
    boardId: "b1",
    boardName: "2학년 국어",
    roomId: "r1",
  });
  const general = { ...chat, source: { ...chat.source, title: "" } };
  const direct = item({ type: "chat", place: "채팅", title: "한유진" });
  const post = item({
    type: "post",
    place: "문서",
    title: "겨울 캠프 안내",
    boardId: "b1",
    boardName: "2학년 국어",
    postId: "p1",
  });

  it("inside one board, starts from the kind of place", () => {
    expect(locationParts(chat, false)).toEqual(["채팅", "2모둠"]);
    expect(locationParts(general, false)).toEqual(["채팅"]);
    expect(locationParts(post, false)).toEqual(["문서", "겨울 캠프 안내"]);
  });

  it("across boards, starts from the board; a post's title stands for the place", () => {
    expect(locationParts(chat, true)).toEqual(["2학년 국어", "채팅", "2모둠"]);
    expect(locationParts(general, true)).toEqual(["2학년 국어", "채팅"]);
    expect(locationParts(post, true)).toEqual(["2학년 국어", "겨울 캠프 안내"]);
    expect(locationParts(direct, true)).toEqual(["채팅", "한유진"]);
  });
});

describe("sourcePath", () => {
  it("links to the post and the board chat room", () => {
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
          type: "chat",
          place: "채팅",
          title: "",
          boardId: "b1",
          roomId: "r1",
        }),
      ),
    ).toBe("/boards/b1?boardChatRoom=r1#chat");
  });

  it("has no screen for a chat outside boards", () => {
    expect(
      sourcePath(
        item({ type: "chat", place: "채팅", title: "한유진", roomId: "r2" }),
      ),
    ).toBeNull();
  });
});

describe("sourceLink", () => {
  it("builds a full address under the academy and school prefix", () => {
    const post = item({
      type: "post",
      place: "문서",
      title: "안내",
      boardId: "b1",
      postId: "p1",
    });
    expect(sourceLink(post, "https://next.altsis.org", "/bmr/s1")).toBe(
      "https://next.altsis.org/bmr/s1/boards/b1/post/p1",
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
  const now = new Date("2026-12-22T09:00:00.000Z");

  it("adds the time when asked, so same-named responses can be told apart", () => {
    const iso = "2026-12-22T00:41:00.000Z";
    expect(formatDate(iso, false, now)).not.toMatch(/:/);
    expect(formatDate(iso, true, now)).toMatch(/\d{1,2}:41/);
    expect(formatDate("not a date", true, now)).toBe("");
  });

  it("leaves the year out for this year only", () => {
    expect(formatDate("2026-11-06T03:00:00.000Z", false, now)).not.toMatch(
      /2026/,
    );
    expect(formatDate("2025-11-06T03:00:00.000Z", false, now)).toMatch(/2025/);
    expect(formatDate("2025-11-06T03:00:00.000Z", true, now)).toMatch(/2025/);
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
    const a = item({ type: "chat", place: "채팅", title: "" }, { id: "a" });
    const b = item({ type: "chat", place: "채팅", title: "" }, { id: "b" });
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

describe("filter kept in the address", () => {
  it("writes only what differs from the default and reads it back", () => {
    const filter = {
      wide: true,
      board: "b1",
      kind: "pdf" as const,
      q: " 안내 ",
    };
    const search = writeFilter("", filter);
    expect(readFilter(search)).toEqual({
      wide: true,
      board: "b1",
      kind: "pdf",
      q: "안내",
    });
    expect(writeFilter(search, EMPTY_FILTER)).toBe("");
  });

  it("leaves other values in the address alone", () => {
    const search = writeFilter("?boardChatRoom=r1", {
      ...EMPTY_FILTER,
      kind: "image",
    });
    expect(new URLSearchParams(search).get("boardChatRoom")).toBe("r1");
    expect(readFilter(search).kind).toBe("image");
  });

  it("reads an unknown kind or an empty address as the default", () => {
    expect(readFilter("?mKind=everything&mScope=x")).toEqual(EMPTY_FILTER);
    expect(readFilter("")).toEqual(EMPTY_FILTER);
  });

  it("opens the board main's materials tab narrowed to one board", () => {
    const path = boardMaterialsPath("b1");
    expect(path).toBe("/boards?mBoard=b1#materials");
    expect(
      readFilter(path.slice(path.indexOf("?"), path.indexOf("#"))),
    ).toEqual({ ...EMPTY_FILTER, board: "b1" });
  });
});

describe("showsBoardName", () => {
  it("names the board when files of several boards are mixed", () => {
    expect(showsBoardName(main, { wide: false, board: "" })).toBe(true);
    expect(showsBoardName(main, { wide: false, board: "b1" })).toBe(false);
    expect(showsBoardName(room, { wide: false, board: "" })).toBe(false);
    expect(showsBoardName(room, { wide: true, board: "" })).toBe(true);
  });
});
