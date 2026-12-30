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

  test("평가·기록 초안은 학생마다 칸의 글을 적는다(「박도윤 것만 짧게」)", () => {
    const rows = [{ studentId: "1", studentName: "김가은", values: { 세특: "가설을 세움", 비고: " " } }, { studentId: "2", studentName: "박도윤", values: {} }];
    const line = draftBodyForHistory({ kind: "evaluation", classTitle: "통합과학", rows });
    expect(line).toContain("[작성한 평가 초안「통합과학」. 아직 저장하지 않은");
    expect(line.endsWith("\n## 김가은\n- 세특: 가설을 세움")).toBe(true);
    expect(draftBodyForHistory({ kind: "archive", rows })).toContain("[작성한 기록 초안. ");
    expect(draftBodyForHistory({ kind: "archive", rows: [] })).toBe("");
  });

  test("본문이 없거나 다른 초안이면 빈 줄", () => {
    expect(draftBodyForHistory({ kind: "document", title: "x", content: " " })).toBe("");
    expect(draftBodyForHistory({ kind: "form", title: "x" })).toBe("");
    expect(draftBodyForHistory(null)).toBe("");
  });

  // 웹 앱 HTML은 서버가 대화에서 읽어 턴 자료로 싣는다(backend alter/core/webApp.js). 기록에는 머리 줄만.
  test("웹 문서는 웹 문서·판·웹 문서 카드 버튼만 적고 HTML은 싣지 않는다", () => {
    const html = "<!doctype html><html><body><script>let a = 1;</script></body></html>";
    const line = draftBodyForHistory({ kind: "document", docType: "web", title: "성경 읽기 앱", content: html, version: 2 });
    expect(line.startsWith("[작성한 웹 문서「성경 읽기 앱」 2판. 실행하는 HTML 앱.")).toBe(true);
    expect(line).toContain("고쳐 달라고 하기");
    expect(line).not.toContain("PDF");
    expect(line).toContain("코드는 이번 턴 자료에 따로 실림");
    expect(line).not.toContain("<script");
    expect(line.endsWith("]")).toBe(true);
  });
});
