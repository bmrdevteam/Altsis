import { DRAFT_HISTORY_CHARS, WEB_DRAFT_HISTORY_CHARS, draftBodyForHistory, draftHistoryChars } from "./draftHistory";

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

  // 2026-12-18 시험 서버: 웹 문서를 일반 문서처럼 적었더니 "체크표가 있어야지"에 앱을 두고 마크다운 문서를 새로 썼다.
  test("웹 문서는 웹 문서·판·웹 문서 카드 버튼을 적고, HTML 전체를 넘길 만큼 길게 둔다", () => {
    const html = "<!doctype html><html><body><script>let a = 1;</script></body></html>";
    const line = draftBodyForHistory({ kind: "document", docType: "web", title: "성경 읽기 앱", content: html, version: 2 });
    expect(line.startsWith("[작성한 웹 문서「성경 읽기 앱」 2판. 실행하는 HTML 앱.")).toBe(true);
    expect(line).toContain("고쳐 달라고 하기");
    expect(line).not.toContain("PDF");
    expect(line.endsWith(`\n${html}`)).toBe(true);
    expect(draftHistoryChars(line)).toBe(WEB_DRAFT_HISTORY_CHARS);
    expect(draftHistoryChars(draftBodyForHistory({ kind: "document", title: "안내", content: "본문" }))).toBe(DRAFT_HISTORY_CHARS);
  });
});
