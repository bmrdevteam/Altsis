import { boardActivitySnapshot, boardAlterLabel } from "./boardAlterContext";

// Alter가 읽는 문맥은 화면 언어와 상관없이 한국어 그대로여야 한다(전환 전과 같은 글).
describe("보드 화면이 Alter에게 알리는 문맥", () => {
  test("화면 이름", () => {
    expect(boardAlterLabel("2학년 프로젝트", false)).toBe("보드 · 2학년 프로젝트");
    expect(boardAlterLabel(undefined, false)).toBe("보드");
    expect(boardAlterLabel("통합과학", true)).toBe("통합과학 · 활동");
    expect(boardAlterLabel(undefined, true)).toBe("활동");
  });

  test("활동 목록 요약: 개수, 공개 여부, 앞 20개", () => {
    const forms = Array.from({ length: 21 }, (_, i) => ({
      _id: `f${i}`,
      title: i === 0 ? "" : `활동 ${i}`,
      isDraft: i === 1,
    }));
    const snapshot = boardActivitySnapshot("2학년 프로젝트", forms, false);
    expect(snapshot.summary).toContain("활동 21개");
    expect(snapshot.items).toHaveLength(20);
    expect(snapshot.items[0]).toEqual({
      id: "f0",
      kind: "activity",
      title: "활동",
      fields: { 상태: "공개" },
    });
    expect(snapshot.items[1].fields).toEqual({ 상태: "비공개" });
    expect(snapshot.isPartial).toBe(true);
    expect(snapshot.totalCount).toBe(21);
  });
});
