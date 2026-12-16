import { screenNumbers, screenOf } from "../screenContext.js";

describe("screenOf", () => {
  test("무엇이 와도 같은 모양", () => {
    expect(screenOf(undefined)).toEqual({ kind: "general", label: "", target: { boardId: "", formId: "", postId: "", syllabusId: "" }, items: [], shown: 0, total: 0, partial: false });
  });

  test("항목 id·종류·잘림", () => {
    const id = "a".repeat(24);
    const view = screenOf({ pageType: "board", boardId: id, chatSnapshot: { items: [{ id, kind: "activity", title: "점검 양식", fields: { 상태: "공개" } }, { id: "x", title: "글" }], totalCount: 5 } });
    expect(view.target.boardId).toBe(id);
    expect(view.items.map((item) => [item.id, item.kind])).toEqual([[id, "activity"], ["", "row"]]);
    expect([view.shown, view.total, view.partial]).toEqual([2, 5, true]);
  });
});

describe("screenNumbers(기준선 context-screen-average)", () => {
  test("값 있는 항목만 세고 빈 칸은 따로", () => {
    const items = [
      { fields: { 제출: "제출", 점수: "8" } },
      { fields: { 제출: "미제출", 점수: "" } },
      { fields: { 제출: "제출", 점수: "6" } },
      { fields: { 제출: "제출", 점수: "9점" } },
    ];
    expect(screenNumbers(items)).toEqual([{ field: "점수", count: 3, blank: 1, sum: 23, mean: 7.67, min: 6, max: 9 }]);
  });
});
