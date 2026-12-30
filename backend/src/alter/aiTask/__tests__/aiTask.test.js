/**
 * AI 작업 요청의 계약·요청문·답변 읽기(DB 없음).
 */
import { answerCodeIn, answerMark, hideOutgoing, newTaskCode, NUMBER_MASK, requestMark, restoreAliases } from "../contract.js";
import { hidePeople, leftoverAliases, peopleList } from "../people.js";
import { askFromConversation, importLine, isAsking, isImportLine, QUESTION_MAX, readerParts, taskTitle } from "../request.js";
import { assembleRequest, missingSlots, missingText, NO_GUIDELINES, PART_MAX } from "../bundle.js";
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

  test("people's names and login ids become aliases; id-like numbers are masked", () => {
    const people = peopleList([{ name: "김철수", userId: "chulsoo01", role: "student" }]);
    const out = hideOutgoing("김철수(chulsoo01) 학생 연락처 010-1234-5678", people, {});
    expect(out.text).toBe("학생1(학생1) 학생 연락처 [연락처1]");
    expect(out.masked).toBe(3);
    expect(restoreAliases(out.text, out.aliases)).toContain("김철수(김철수)");
  });

  test("phone numbers become aliases however they are written, and are restored", () => {
    const said = "문의:010-1234-5678, 010.1234.5678, 010 1234 5678, 01012345678, 교무실:02-123-4567, (031-1234-5678)";
    const out = hideOutgoing(said);
    expect(out.text).toBe("문의:[연락처1], [연락처2], [연락처3], [연락처4], 교무실:[연락처5], ([연락처6])");
    expect(restoreAliases(out.text, out.aliases)).toBe(said);
  });

  test("other id-like numbers stay masked after a Korean label; page values, ids and addresses are left alone", () => {
    expect(hideOutgoing("학번:20240123, 주민번호:900101-1234567").text).toBe(`학번:${NUMBER_MASK}, 주민번호:${NUMBER_MASK}`);
    const kept = "z-index:999999; https://a.kr/p/20240123?x=123456 19cf85ff-7393-4416-8799-040112345678 2026-12-31 1,234,567원";
    expect(hideOutgoing(kept).text).toBe(kept);
  });

  test("mail addresses become aliases across calls, whole even when they hold a login id, and are restored", () => {
    const people = peopleList([{ name: "김철수", userId: "chulsoo01", role: "student" }]);
    const aliases = {};
    const first = hideOutgoing("문의:camp@school.kr, 김철수 chulsoo01@school.kr(camp@school.kr)", people, aliases);
    expect(first.text).toBe("문의:[이메일1], 학생1 [이메일2]([이메일1])");
    expect(first.masked).toBe(4);
    const next = hideOutgoing("[이메일3]은 앞 요청에서 남은 글. nurse@school.kr", people, aliases);
    expect(next.text).toBe("[이메일3]은 앞 요청에서 남은 글. [이메일4]");
    expect(restoreAliases(first.text, aliases)).toBe("문의:camp@school.kr, 김철수 chulsoo01@school.kr(camp@school.kr)");
  });
});

describe("people", () => {
  // 2026-12-20 휴대폰 확인: 응답 화면 요청에 응답자 이름 「관리자뮤즈」와 아이디 「adminMuse」가 그대로 나갔다.
  const rows = [
    { name: "김철수", userId: "chulsoo01", role: "student" },
    { name: "관리자뮤즈", userId: "adminMuse" },
    { name: "박선생", userId: "teachpark", role: "teacher" },
    { name: "박선생", userId: "teachpark" },
    { name: "이수", userId: "lee", role: "student" },
  ];
  const people = peopleList(rows);

  test("teachers, admins and users outside the season are hidden too, with role-shaped aliases", () => {
    const out = hidePeople("응답자: 관리자뮤즈 (adminMuse), 담임 박선생, 학생 김철수", people, {});
    expect(out.text).toBe("응답자: 사람1 (사람1), 담임 교사1, 학생 학생1");
    expect(out.aliases).toEqual({ 관리자뮤즈: "사람1", 박선생: "교사1", 김철수: "학생1" });
  });

  test("short names only as whole words; short ids are left alone", () => {
    const out = hidePeople("이수 학생, 이수학 공부, lee", people, {});
    expect(out.text).toBe("학생1 학생, 이수학 공부, lee");
  });

  test("aliases continue across calls and never collide", () => {
    const aliases = {};
    hidePeople("김철수", people, aliases);
    const next = hidePeople("박선생과 김철수", people, aliases);
    expect(next.text).toBe("교사1과 학생1");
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

  test("reader parts carry the ask, the shape for the kind, and the revise line", () => {
    const parts = readerParts({ kind: "activity", lines: ["독서 퀴즈 5문항"], revise: { title: "독서 퀴즈" }, extra: [null, { label: "이 화면", text: "보드 글 3개" }] });
    expect(parts.title).toContain("「독서 퀴즈」 활동을 고쳐 주세요");
    expect(parts.material.map((p) => p.label)).toEqual(["선생님 말", "이 화면"]);
    expect(parts.shape).toContain('"fields"');
    expect(parts.shape).toContain("correctAnswer");
    expect(parts.shape).toContain("전체를 주세요");
  });
});

describe("request bundle", () => {
  const full = { code: "K7Q2M", title: "문서 초안을 부탁해요.", task: "안내문을 써 주세요.", material: [{ label: "선생님 말", text: "체험학습 안내" }], guidelines: "### 가정통신문\n존댓말", shape: "본문은 마크다운으로" };

  test("one text holds the task, material, school guidelines and the answer shape", () => {
    const { text, sections } = assembleRequest(full);
    expect(text.startsWith(requestMark("K7Q2M"))).toBe(true);
    for (const part of ["## 할 일", "안내문을 써 주세요.", "### 선생님 말", "체험학습 안내", "## 학교 지침", "존댓말", "## 돌려주는 모양", answerMark("K7Q2M"), "- 본문은 마크다운으로"]) expect(text).toContain(part);
    expect(sections.map((s) => s.label)).toEqual(["할 일", "선생님 말", "학교 지침"]);
  });

  test("a missing slot stops the request and names it; no guidelines is said out loud", () => {
    expect(missingSlots({ ...full, task: " ", material: [{ label: "x", text: "" }], shape: "" })).toEqual(["할 일", "자료", "돌려줄 모양"]);
    expect(assembleRequest({ ...full, material: [] }).missing).toEqual(["자료"]);
    expect(missingText(["자료"])).toContain("빠진 것: 자료");
    expect(assembleRequest({ ...full, guidelines: "" }).text).toContain(NO_GUIDELINES);
  });

  test("a part over the cap is cut and says so", () => {
    const { text } = assembleRequest({ ...full, material: [{ label: "이 화면", text: "가".repeat(PART_MAX + 5) }] });
    expect(text).toContain("(여기서 잘렸어요: 전체");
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

describe("받은 초안을 다시 맡길 때(2026-12-22 #DPNVR)", () => {
  test("「답변 가져오기」 줄은 선생님 말이 아니라 끝난 일이다", () => {
    expect(importLine({ length: 423 })).toBe("AI 작업 답변 가져오기 (423자)");
    expect(isImportLine(importLine({ image: true }))).toBe(true);
    const history = [
      { role: "user", content: "병원비 기안 써 줘" },
      { role: "assistant", content: "AI 작업 요청을 만들었어요." },
      { role: "user", content: importLine({ length: 423 }) },
      { role: "assistant", content: "AI가 쓴 응답 초안을 받았어요." },
    ];
    const out = askFromConversation("금액 줄을 표로 바꿔 줘", history);
    expect(out.said).toEqual(["금액 줄을 표로 바꿔 줘"]);
    expect(out.said.join(" ")).not.toContain("가져오기");
    // 이번 말이 그 표시여도 선생님 말로 세지 않는다.
    expect(askFromConversation(importLine({ length: 10 }), []).said).toEqual([]);
  });

  test("글에 이미 있는 별칭 꼴과 겹치지 않게 번호를 고르고, 되돌리지 못한 별칭은 알린다", () => {
    const people = peopleList([{ name: "김철수", userId: "kim01", role: "student" }]);
    const aliases = {};
    const hidden = hidePeople("대상: 학생1, 김철수", people, aliases);
    expect(hidden.text).toBe("대상: 학생1, 학생2");
    expect(aliases).toEqual({ 김철수: "학생2" });
    expect(leftoverAliases(restoreAliases(hidden.text, aliases), aliases)).toEqual(["학생1"]);
  });
});
