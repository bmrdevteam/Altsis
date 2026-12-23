import { hrefForGoalItem } from "./goalHref";

describe("hrefForGoalItem", () => {
  test("courses tabs use hash routes (탭 키 — 옛 한글 해시는 수업 화면이 legacy로 연다)", () => {
    expect(hrefForGoalItem({ sectionKey: "enrolled", label: "x" })).toBe(
      "/courses#enrolled"
    );
    expect(hrefForGoalItem({ sectionKey: "created", label: "x" })).toBe(
      "/courses#created"
    );
    expect(hrefForGoalItem({ sectionKey: "mentoring", label: "x" })).toBe(
      "/courses#mentoring"
    );
  });

  test("archive always goes to myArchive and encodes label", () => {
    expect(
      hrefForGoalItem({
        sectionKey: "archive",
        itemId: "archive:봉사/활동",
        label: "봉사/활동",
      })
    ).toBe(`/myArchive/${encodeURIComponent("봉사/활동")}`);
  });

  test("board overall vs form boardId", () => {
    expect(
      hrefForGoalItem({
        sectionKey: "board",
        itemId: "board:전체 할 일",
        label: "전체 할 일",
      })
    ).toBe("/boards#todos");
    expect(
      hrefForGoalItem({
        sectionKey: "board",
        itemId: "board:form:f1",
        label: "양식",
        boardId: "b1",
      })
    ).toBe("/boards/b1");
  });
});
