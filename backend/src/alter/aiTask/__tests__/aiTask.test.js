/**
 * AI 작업 요청의 계약·요청문·답변 읽기(DB 없음).
 */
import { answerCodeIn, answerMark, maskOutgoing, newTaskCode, NUMBER_MASK, requestMark } from "../contract.js";
import { askFromConversation, isAsking, QUESTION_MAX, requestText, rulesText, taskTitle } from "../request.js";
import { activityRead, ANSWER_MAX, cleanAnswer, countBlocks, DOC_CONTENT_MAX, FALLBACK_TITLE, joinContinuation, pageEnded, pageInAnswer, readDocumentAnswer, WEB_FALLBACK_TITLE } from "../answer.js";
import { WEB_DOC_MAX_BYTES } from "../../core/webPage.js";

const user = (content) => ({ role: "user", content });
const alter = (content) => ({ role: "assistant", content });

describe("contract", () => {
  test("code has 5 unambiguous characters", () => {
    const code = newTaskCode(() => Buffer.from([0, 1, 2, 3, 31]));
    expect(code).toBe("ABCD9");
    expect(newTaskCode()).toMatch(/^[A-HJ-NP-Z2-9]{5}$/);
  });

  test("answer mark is found leniently; the request mark is not an answer", () => {
    expect(answerCodeIn(`안녕하세요!\n${answerMark("K7Q2M")}\n# 제목`)).toBe("K7Q2M");
    expect(answerCodeIn("[altsis # k7q2m]")).toBe("K7Q2M");
    expect(answerCodeIn(requestMark("K7Q2M"))).toBe("");
    expect(answerCodeIn("그냥 말")).toBe("");
  });

  test("student names and id-like numbers are masked", () => {
    const out = maskOutgoing("김철수 학생 연락처 010-1234-5678", ["김철수"]);
    expect(out.text).not.toContain("김철수");
    expect(out.text).toContain(NUMBER_MASK);
    expect(out.masked).toBe(2);
  });
});

describe("request", () => {
  test("walks back through Alter's questions to the first request (screenshot flow)", () => {
    const history = [
      user("새 문서를 만들고 싶어요"),
      alter("어떤 것을 만들까요?\n[보인 보기] 글 문서 / 보드에 올릴 글 / 보드 활동"),
      user("글 문서"),
      alter("문서 종류, 주제와 내용, 날짜·장소·대상을 알려 주세요."),
    ];
    const { lines, said } = askFromConversation("가정통신문, 12월 26일 체험학습 안내", history);
    expect(lines[0]).toBe("새 문서를 만들고 싶어요");
    expect(lines[1]).toContain("보기: 글 문서");
    expect(said).toEqual(["새 문서를 만들고 싶어요", "글 문서", "가정통신문, 12월 26일 체험학습 안내"]);
    expect(taskTitle(said)).toBe("가정통신문, 12월 26일 체험학습 안내");
  });

  test("stops at finished work and long answers", () => {
    expect(isAsking("안내문을 썼어요.\n\n[작성한 문서「안내」]")).toBe(false);
    expect(isAsking("[확인 카드: 사용자가 눌러 반영함] 만들었어요.")).toBe(false);
    expect(isAsking("가".repeat(QUESTION_MAX + 1))).toBe(false);
    const { lines } = askFromConversation("5문항", [user("어제 일"), alter("썼어요.\n\n[작성한 문서「안내」]"), user("퀴즈 만들래"), alter("몇 문항으로 할까요?")]);
    expect(lines).toEqual(["퀴즈 만들래", "(Alter가 물음: 몇 문항으로 할까요?)", "5문항"]);
  });

  test("request text is short and points at the rules; activity rules carry the JSON shape", () => {
    const text = requestText({ kind: "activity", code: "K7Q2M", lines: ["독서 퀴즈 5문항"], revise: { title: "독서 퀴즈" } });
    expect(text).toContain("「독서 퀴즈」 활동을 고쳐 주세요");
    expect(text).toContain(answerMark("K7Q2M"));
    const rules = rulesText({ kind: "activity", code: "K7Q2M", guidelines: "", revise: true });
    expect(rules).toContain('"fields"');
    expect(rules).toContain("correctAnswer");
    expect(rules).toContain("전체를 주세요");
    expect(rulesText({ kind: "document", code: "K7Q2M", guidelines: "### 가정통신문\n존댓말" })).toContain("존댓말");
  });
});

describe("answer", () => {
  test("reads a document even with a greeting, the mark and a wrapping fence", () => {
    const raw = "네, 작성했어요!\n```markdown\n[Altsis #K7Q2M]\n# 체험학습 안내\n\n학부모님께.\n\n| 준비물 | 비고 |\n| --- | --- |\n| 도시락 | |\n\n감사합니다.\n```";
    expect(cleanAnswer("[Altsis #K7Q2M]\n# 제목\n본문")).toBe("# 제목\n본문");
    const doc = readDocumentAnswer(raw);
    expect(doc.code).toBe("K7Q2M");
    expect(doc.title).toBe("체험학습 안내");
    expect(doc.content).toContain("| 준비물 |");
    expect(doc.read).toBe("제목 · 본문 3문단 · 표 1개");
  });

  test("no heading falls back; empty is an error", () => {
    expect(readDocumentAnswer("한 줄짜리 본문입니다. 길게 이어지는 문장 하나만 있어요.").title).toBe(FALLBACK_TITLE);
    expect(readDocumentAnswer("[Altsis #K7Q2M]").error).toBeTruthy();
    expect(countBlocks("## 소제목\n\n문단 하나\n\n문단 둘")).toEqual({ paragraphs: 2, tables: 0 });
  });

  test("activity read counts questions and answers", () => {
    const read = activityRead({ title: "퀴즈", fields: [{ type: "content" }, { type: "radio", correctAnswer: "가" }, { type: "radio" }] });
    expect(read).toBe("제목 · 문항 2개 · 정답 1개");
  });
});

// 2026-12-19 시험 서버: 바깥 AI가 만든 웹 문서가 2만 자에서 말없이 잘려 들어왔다.
describe("long answers and web documents", () => {
  const page = (body) => `<!doctype html>\n<html><head><title>성경 퀴즈</title></head><body>\n${body}\n<script>let n = 1;</script>\n</body></html>`;

  test("a long document is kept whole, and one over the limit is refused with numbers, never cut", () => {
    const long = `# 긴 안내\n\n${"가".repeat(60000)}`;
    expect(readDocumentAnswer(long).content.length).toBe(60000);
    const over = readDocumentAnswer(`# 긴 안내\n\n${"가".repeat(DOC_CONTENT_MAX + 1)}`);
    expect(over.error).toContain("100,001자");
    expect(readDocumentAnswer("x".repeat(ANSWER_MAX + 1)).error).toContain("400,000자까지");
  });

  test("a web page in an app answer is read whole as a web document, with talk around it", () => {
    const html = page("<p>" + "말씀 ".repeat(20000) + "</p>");
    expect(html.length).toBeGreaterThan(50000);
    const doc = readDocumentAnswer(`[Altsis #K7Q2M]\n여기 웹 문서예요:\n\`\`\`html\n${html}\n\`\`\`\n즐겁게 쓰세요!`);
    expect(doc).toMatchObject({ code: "K7Q2M", docType: "web", title: "성경 퀴즈", complete: true });
    expect(doc.content).toBe(html);
    expect(doc.read).toMatch(/^웹 문서 \d+KB$/);
  });

  test("an unwrapped page drops text after </html>; no title falls back", () => {
    expect(pageInAnswer("설명\n<!doctype html><html><body>a</body></html>\n끝")).toBe("<!doctype html><html><body>a</body></html>");
    expect(readDocumentAnswer("<!doctype html><html><body><script>x</script></body></html>").title).toBe(WEB_FALLBACK_TITLE);
  });

  test("a page cut by the app is flagged, and the continuation is joined", () => {
    const cut = readDocumentAnswer("[Altsis #K7Q2M]\n```html\n<!doctype html><html><body><script>let a = 1;\nfor (const x of [1]) {");
    expect(cut.complete).toBe(false);
    expect(pageEnded("<div><script>a</script></div>")).toBe(true);
    const joined = readDocumentAnswer("이어서 쓸게요.\n```html\n}\n</script></body></html>\n```", { partial: cut.content });
    expect(joined).toMatchObject({ docType: "web", complete: true });
    expect(joined.content).toBe("<!doctype html><html><body><script>let a = 1;\nfor (const x of [1]) {\n}\n</script></body></html>");
    expect(joined.read).toContain("이어 받은 답을 붙임");
    // 앱이 처음부터 다시 쓴 온전한 페이지는 앞부분에 붙이지 않는다.
    const fresh = readDocumentAnswer(page("새로"), { partial: cut.content });
    expect(fresh.content.startsWith("<!doctype html>\n<html>")).toBe(true);
    expect(joinContinuation("<p>a", "b</p>")).toBe("<p>a\nb</p>");
  });

  test("a page over the runnable size is refused, not cut", () => {
    const big = readDocumentAnswer(page("a".repeat(WEB_DOC_MAX_BYTES)));
    expect(big.error).toContain("300KB까지");
  });
});
