import { draftBodyForHistory } from "./draftHistory";

describe("다음 턴 기록에 넣는 초안 줄", () => {
  test("문서는 본문과 함께 카드 버튼을 적는다(PDF 질문에 문서를 다시 쓰지 않게)", () => {
    const line = draftBodyForHistory({ kind: "document", title: "공개수업 안내", content: "본문" });
    expect(line).toContain("[작성한 문서「공개수업 안내」. 사용자 화면의 카드에 있는 버튼: ");
    expect(line).toContain("PDF로 받기");
    expect(line).toContain("마크다운으로 받기");
    expect(line.endsWith("\n본문")).toBe(true);
  });

  test("활동은 설명을 쓰고 마크다운 받기는 없다", () => {
    const line = draftBodyForHistory({ kind: "activity", title: "체험", description: "설명" });
    expect(line).toContain("[작성한 활동「체험」");
    expect(line).not.toContain("마크다운");
  });

  test("본문이 없거나 다른 초안이면 빈 줄", () => {
    expect(draftBodyForHistory({ kind: "document", title: "x", content: " " })).toBe("");
    expect(draftBodyForHistory({ kind: "form", title: "x" })).toBe("");
    expect(draftBodyForHistory(null)).toBe("");
  });
});
