import {
  initialBoardId,
  wantsBoardPlacement,
  canApplyHere,
  destinationPath,
  destinationState,
  draftDestinationKind,
  isPendingApplyFresh,
  openBoardOf,
  pickBoardForRequest,
} from "./draftDestination";

const boards = [
  { _id: "b1", name: "나의 보드", isActive: true },
  { _id: "b2", name: "상담 프로젝트 : 우주정거장", isActive: true },
  { _id: "b3", name: "보드", isActive: true },
  { _id: "b4", name: "옛 보드", isActive: false },
];

describe("draftDestination (2026-12-10 사용 테스트)", () => {
  it("활동·문서 초안만 옮겨 채운다", () => {
    expect(draftDestinationKind({ kind: "activity" })).toBe("activity");
    expect(draftDestinationKind({ kind: "document" })).toBe("document");
    expect(draftDestinationKind({ kind: "archive" })).toBeNull();
    expect(draftDestinationKind(null)).toBeNull();
  });

  it("발표·시트·홈페이지는 새로 만든 초안만 옮기고, 그 모드로 연 새 글로 간다", () => {
    expect(draftDestinationKind({ kind: "deck", title: "광합성", pages: [] })).toBe("slides");
    expect(draftDestinationKind({ kind: "sheet", title: "예산", ops: [], fresh: true })).toBe("sheet");
    expect(draftDestinationKind({ kind: "site", title: "축제", look: "riso", site: { sections: [] } })).toBe("site");
    // 열린 것을 고치는 초안
    expect(draftDestinationKind({ kind: "deck", title: "광합성", pages: [], edits: { key: "k", ops: [] } })).toBeNull();
    expect(draftDestinationKind({ kind: "sheet", title: "예산", ops: [] })).toBeNull();
    expect(draftDestinationKind({ kind: "site", title: "축제", look: "", ops: [] })).toBeNull();
    expect(destinationPath("slides", "b1")).toBe("/boards/b1/create");
    expect(destinationState("slides")).toEqual({ importedMode: "slides" });
    expect(destinationState("document")).toBeUndefined();
  });

  it("지금 화면이 받을 수 있으면 옮기지 않는다", () => {
    expect(canApplyHere("activity", { applyActivityDraft: () => ({}) })).toBe(true);
    expect(canApplyHere("activity", { applyDocumentDraft: () => ({}) })).toBe(false);
    expect(canApplyHere("document", null)).toBe(false);
    expect(canApplyHere("slides", { applyDeckDraft: async () => null })).toBe(true);
    expect(canApplyHere("site", { applyDeckDraft: async () => null })).toBe(false);
  });

  it("보드 새 활동·새 글 경로를 만든다", () => {
    expect(destinationPath("activity", "b1")).toBe("/boards/b1?form=new#activities");
    expect(destinationPath("document", "b1")).toBe("/boards/b1/create");
  });

  it("요청 문장에서 가장 길게 맞는 보드 이름을 고르고 닫힌 보드는 뺀다", () => {
    expect(pickBoardForRequest(boards, "나의 보드 활동에 게임 활동을 만들어주세요")?._id).toBe("b1");
    expect(pickBoardForRequest(boards, "「상담 프로젝트: 우주정거장」에 활동 만들어 줘")?._id).toBe("b2");
    expect(pickBoardForRequest(boards, "옛 보드에 넣어 줘")?._id).toBe("b3");
    expect(pickBoardForRequest(boards, "게임 활동 만들어 줘")).toBeNull();
  });

  it("2분이 지난 대기 초안은 버린다", () => {
    const pending = { msgId: "m", kind: "activity" as const, boardId: "b1", boardName: "x", draft: {}, createdAt: 0 };
    expect(isPendingApplyFresh(pending, 60_000)).toBe(true);
    expect(isPendingApplyFresh(pending, 200_000)).toBe(false);
  });
});

describe("wantsBoardPlacement", () => {
  it("보드에 올리겠다는 요청에만 이동 버튼을 붙인다", () => {
    expect(wantsBoardPlacement("가을에 대한 시를 써줘")).toBe(false);
    expect(wantsBoardPlacement("학부모 공지 써서 나의 보드에 올려줘")).toBe(true);
    expect(wantsBoardPlacement("가정통신문 초안 작성해줘")).toBe(true);
    expect(wantsBoardPlacement("전개 3은 10분으로 줄이고 남는 5분은 정리 시간에 넣어 줘")).toBe(false);
  });
});

describe("initialBoardId (2026-12-11 측정)", () => {
  const boards = [
    { _id: "notice", name: "공지사항" },
    { _id: "class", name: "3학년 1반" },
    { _id: "old", name: "지난 보드", isActive: false },
  ];

  test("요청에 보드 이름이 있으면 그 보드를 고른다", () => {
    expect(initialBoardId(boards, "3학년 1반에 상담 안내문 올려줘")).toBe("class");
  });

  test("이름이 없으면 첫 보드를 추측하지 않고 비워 둔다", () => {
    expect(initialBoardId(boards, "학부모 상담 안내문 써서 올려줘")).toBe("");
  });

  test("이름이 없으면 지금 열어 둔 보드를 고른다. 요청에 적은 이름이 먼저다", () => {
    expect(initialBoardId(boards, "안내문 올려줘", "class")).toBe("class");
    expect(initialBoardId(boards, "공지사항에 올려줘", "class")).toBe("notice");
    expect(initialBoardId(boards, "안내문 올려줘", "old")).toBe("");
  });

  test("주소에서 열어 둔 보드를 읽는다", () => {
    const id = "6b32cd106b70a06e3a30a063";
    expect(openBoardOf(`/alt/school/boards/${id}/post/1`)).toBe(id);
    expect(openBoardOf("/alt/school/boards")).toBe("");
  });

  test("쓸 수 있는 보드가 하나뿐이면 그 보드를 고른다", () => {
    expect(initialBoardId(boards.slice(1), "안내문 올려줘")).toBe("class");
  });
});
