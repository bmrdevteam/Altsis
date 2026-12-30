/**
 * AI 작업 요청 턴: 모델 없이 요청을 꾸리고(학생은 안 됨), 가져온 답변을 초안으로 읽는다.
 */
import { peopleList } from "../../src/alter/aiTask/people.js";
import { buildAiTaskTurn, NO_SOURCE_TEXT, readAiTaskAnswer, SOURCE_MAX, STUDENT_TEXT, activitySourceText } from "../../src/services/alterAiTask.js";
import { PART_MAX } from "../../src/alter/aiTask/bundle.js";

const base = { academyId: "a1", user: { _id: "u1" }, seasonId: "s1", history: [] };
const deps = { isStudent: async () => false, people: async () => peopleList([{ name: "김철수", userId: "chulsoo01", role: "student" }]), guidelines: async () => "### 가정통신문\n존댓말로", code: () => "K7Q2M" };

describe("buildAiTaskTurn", () => {
  test("new document: no draft, one request text holding guidelines and shape, names masked", async () => {
    const out = await buildAiTaskTurn({ ...base, mode: { kind: "document" }, message: "김철수 포함 2학년 체험학습 안내문" }, deps);
    expect(out.draft).toBeNull();
    expect(out.tokenUsage).toBeNull();
    expect(out.aiTask.code).toBe("K7Q2M");
    expect(out.aiTask.kind).toBe("document");
    expect(out.aiTask.text).not.toContain("김철수");
    expect(out.aiTask.text).toContain("[Altsis #K7Q2M]");
    expect(out.aiTask.text).toContain("존댓말로");
    expect(out.aiTask.text).toContain("## 돌려주는 모양");
    expect(out.aiTask.files).toEqual([]);
    expect(out.text).toContain("1곳을 「학생1」처럼 바꿔 실었어요");
    expect(out.aiTaskReplay).toEqual({ aliases: { 김철수: "학생1" } });
  });

  test("new document carries the open screen's data as material, masked", async () => {
    const chatSnapshot = { summary: "2학년 명단", items: [{ title: "김철수", fields: { 반: "2-1" } }], totalCount: 1 };
    const out = await buildAiTaskTurn({ ...base, mode: { kind: "document" }, message: "명단 안내문", context: { label: "명단", chatSnapshot } }, deps);
    expect(out.aiTask.text).toContain("### 이 화면: 명단");
    expect(out.aiTask.text).toContain("2학년 명단");
    expect(out.aiTask.text).not.toContain("김철수");
    expect(out.aiTask.sections.map((s) => s.label)).toContain("이 화면: 명단");
  });

  test("revise carries the current content as a file and takes its kind", async () => {
    const findSource = async () => ({ kind: "activity", title: "독서 퀴즈", text: '{"title":"독서 퀴즈"}', from: "draft" });
    const out = await buildAiTaskTurn({ ...base, mode: { revise: { from: "draft", messageId: "m1" } }, message: "5문항으로 늘려 줘" }, { ...deps, findSource });
    expect(out.aiTask.kind).toBe("activity");
    expect(out.aiTask.revise).toBe("draft");
    expect(out.aiTask.files).toEqual([]);
    expect(out.aiTask.text).toContain("### 지금 활동");
    expect(out.aiTask.text).toContain("독서 퀴즈");
    const none = await buildAiTaskTurn({ ...base, mode: { revise: { from: "draft", messageId: "m1" } }, message: "x" }, { ...deps, findSource: async () => null });
    expect(none.text).toBe(NO_SOURCE_TEXT);
    expect(none.aiTask).toBeUndefined();
  });

  test("revise with the content sent from the screen needs no lookup", async () => {
    const out = await buildAiTaskTurn({ ...base, mode: { revise: { from: "screen", document: { title: "안내", content: "김철수 학부모님께" } } }, message: "표로" }, deps);
    expect(out.aiTask).toMatchObject({ kind: "document", revise: "screen", title: "안내 고치기" });
    expect(out.aiTask.text).toContain("### 지금 문서\n# 안내");
    expect(out.aiTask.text).not.toContain("김철수");
  });

  test("students cannot; text attachments go as masked files", async () => {
    const student = await buildAiTaskTurn({ ...base, mode: { kind: "document" }, message: "x" }, { ...deps, isStudent: async () => true });
    expect(student.text).toBe(STUDENT_TEXT);
    const out = await buildAiTaskTurn({ ...base, mode: { kind: "document" }, message: "이 자료로", context: { attachments: [{ kind: "text", name: "일정.pdf", text: "김철수 9시" }, { kind: "image", name: "a.png", text: "" }, { kind: "text", name: "긴.txt", text: `김철수 ${"가".repeat(PART_MAX)}` }] } }, deps);
    expect(out.aiTask.text).toContain("### 첨부: 일정");
    expect(out.aiTask.text).not.toContain("김철수");
    expect(out.aiTask.files.map((f) => f.name)).toEqual(["긴.txt"]);
    expect(out.aiTask.files[0].text).not.toContain("김철수");
  });
});

describe("phone check 2026-12-20", () => {
  test("a response screen's respondent name and login id do not go out, whoever the respondent is", async () => {
    const people = async () => peopleList([{ name: "김철수", userId: "chulsoo01", role: "student" }, { name: "관리자뮤즈", userId: "adminMuse" }]);
    const chatSnapshot = { summary: "양식 응답 — 휴가 기안", items: [{ title: "관리자뮤즈 (adminMuse)", fields: { 응답자: "관리자뮤즈", 아이디: "adminMuse", 사유: "가족 행사" } }], totalCount: 1 };
    const out = await buildAiTaskTurn({ ...base, mode: { kind: "document" }, message: "이 응답으로 안내문", context: { label: "휴가 기안", chatSnapshot } }, { ...deps, people });
    expect(out.aiTask.text).not.toMatch(/관리자뮤즈|adminMuse/);
    expect(out.aiTask.text).toContain("사람1");
    expect(out.aiTask.text).not.toContain("가려서 보냈어요");
    const back = await readAiTaskAnswer({ ...base, task: { kind: "document", title: "안내" }, text: "[Altsis #K7Q2M]\n# 안내\n\n사람1 선생님의 휴가 안내", replay: out.aiTaskReplay });
    expect(back.result.draft.content).toContain("관리자뮤즈 선생님의 휴가 안내");
  });

  test("a long ask is carried whole, not cut at 2,000 characters", async () => {
    const long = `긴 요청 ${"가".repeat(4500)} 끝말`;
    const out = await buildAiTaskTurn({ ...base, mode: { kind: "document" }, message: long }, deps);
    expect(out.aiTask.text).toContain("끝말");
  });

  test("an activity question with an unknown type name is read, not dropped, and the teacher is told", async () => {
    const json = '[Altsis #K7Q2M]\n```json\n{"title":"설문","fields":[{"label":"좋아하는 계절","type":"multiple_choice","options":["봄","여름"]},{"label":"까닭","type":"long answer"},{"label":"점수","type":"???","options":["1","2"]}]}\n```';
    const attach = async (args) => ({ draft: args.draft, confirmation: { id: "c1" } });
    const out = await readAiTaskAnswer({ ...base, task: { kind: "activity", title: "설문" }, text: json }, { attach });
    expect(out.result.draft.fields.map((f) => f.type)).toEqual(["radio", "textarea", "radio"]);
    expect(out.result.text).toContain("문항 3개는 종류 이름이 달라");
  });
});

describe("연락처", () => {
  const MAIL = "camp@school.kr";

  test("요청문, 첨부 파일, 제목 어디에도 나가지 않고, 문서 답에서는 되돌아온다", async () => {
    const context = { attachments: [{ kind: "text", name: "일정.txt", text: `담당 ${MAIL}` }, { kind: "text", name: "긴.txt", text: `${MAIL} ${"가".repeat(PART_MAX)}` }] };
    const out = await buildAiTaskTurn({ ...base, mode: { kind: "document" }, message: `문의는 ${MAIL}`, context }, deps);
    expect(JSON.stringify(out.aiTask)).not.toContain(MAIL);
    expect(out.aiTask.text).toContain("문의는 [이메일1]");
    expect(out.aiTask.files[0].text).toContain("[이메일1]");
    const back = await readAiTaskAnswer({ ...base, task: { kind: "document", title: "안내" }, text: "[Altsis #K7Q2M]\n# 안내\n\n문의: [이메일1]", replay: out.aiTaskReplay });
    expect(back.result.draft.content).toContain(`문의: ${MAIL}`);
  });

  test("활동 답에서도 되돌아오고, 바깥 AI가 지어낸 주소는 가린다", async () => {
    const out = await buildAiTaskTurn({ ...base, mode: { kind: "activity" }, message: `신청 활동. 문의는 ${MAIL}, 전화:010-1234-5678` }, deps);
    const answer = `[Altsis #K7Q2M]\n${JSON.stringify({ title: "신청", description: "문의 [이메일1], [연락처1], made@up.com", fields: [{ label: "이름", type: "text" }] })}`;
    const attach = async ({ draft }) => ({ draft, confirmation: { id: "c1" } });
    const back = await readAiTaskAnswer({ ...base, task: { kind: "activity", title: "신청" }, text: answer, replay: out.aiTaskReplay }, { attach });
    expect(back.result.draft.description).toBe(`문의 ${MAIL}, 010-1234-5678, [이메일]`);
    expect(JSON.stringify(out.aiTask)).not.toContain("1234-5678");
  });
});

describe("readAiTaskAnswer", () => {
  test("document answer becomes a document draft card marked as from outside", async () => {
    const out = await readAiTaskAnswer({ ...base, task: { kind: "document", title: "안내" }, text: "[Altsis #K7Q2M]\n# 체험학습 안내\n\n학부모님께." });
    expect(out.result.draft).toMatchObject({ kind: "document", writeMode: "create", title: "체험학습 안내", source: "aiTask" });
    expect(out.result.text).toContain("제목 · 본문 1문단을 읽었어요");
  });

  test("activity answer goes through the activity draft normalizer and gets a confirmation", async () => {
    const json = '[Altsis #K7Q2M]\n```json\n{"title":"독서 퀴즈","fields":[{"label":"주인공은?","type":"radio","options":["가","나"],"correctAnswer":"가","points":1}],"settings":{"quizMode":true}}\n```';
    let attached = null;
    const attach = async (args) => {
      attached = args;
      return { draft: args.draft, confirmation: { id: "c1" } };
    };
    const out = await readAiTaskAnswer({ ...base, task: { kind: "activity", title: "퀴즈", revise: "screen" }, text: json }, { attach });
    expect(attached.skillId).toBe("activity-draft");
    expect(out.result.draft).toMatchObject({ kind: "activity", writeMode: "refine", formType: "quiz", source: "aiTask" });
    expect(out.result.confirmation).toEqual({ id: "c1" });
    expect(out.result.text).toContain("문항 1개 · 정답 1개를 읽었어요");
    const bad = await readAiTaskAnswer({ ...base, task: { kind: "activity" }, text: "JSON 없음" });
    expect(bad.error).toBeTruthy();
  });

  test("activity open/close wall times are read in the school time zone (Seoul when none is given)", async () => {
    const json = '[Altsis #K7Q2M]\n```json\n{"title":"설문","fields":[{"label":"이름","type":"text"}],"settings":{"openAt":"2026-12-28T09:00","closeAt":"2026-12-30T18:00"}}\n```';
    const attach = async (args) => ({ draft: args.draft, confirmation: { id: "c1" } });
    const seoul = await readAiTaskAnswer({ ...base, task: { kind: "activity", title: "설문" }, text: json }, { attach });
    expect([seoul.result.draft.settings.openAt, seoul.result.draft.settings.closeAt]).toEqual(["2026-12-28T00:00:00.000Z", "2026-12-30T09:00:00.000Z"]);
    const ny = await readAiTaskAnswer({ ...base, task: { kind: "activity", title: "설문" }, text: json, timeZone: "America/New_York" }, { attach });
    expect([ny.result.draft.settings.openAt, ny.result.draft.settings.closeAt]).toEqual(["2026-12-28T14:00:00.000Z", "2026-12-30T23:00:00.000Z"]);
  });

  test("activity source keeps only fields an outside AI can read", () => {
    const text = activitySourceText({ title: "t", fields: [{ _id: "x", label: "q", type: "radio", options: ["a"], correctAnswer: "a", hidden: true }], settings: { quizMode: true } });
    expect(JSON.parse(text)).toEqual({ title: "t", description: "", fields: [{ label: "q", type: "radio", options: ["a"], correctAnswer: "a" }], settings: { quizMode: true } });
  });
});

describe("web documents through the answer path", () => {
  test("a cut page is held as partial with no draft; the continuation becomes a web draft", async () => {
    const first = await readAiTaskAnswer({ ...base, task: { kind: "document", title: "퀴즈" }, text: "[Altsis #K7Q2M]\n```html\n<!doctype html><html><body><script>let a = 1;" });
    expect(first.result.draft).toBeNull();
    expect(first.result.text).toContain("이어서 써 줘");
    expect(first.partial.content).toContain("let a = 1;");
    const second = await readAiTaskAnswer({ ...base, task: { kind: "document", title: "퀴즈" }, text: "</script></body></html>", partial: first.partial });
    expect(second.partial).toBeUndefined();
    expect(second.result.draft).toMatchObject({ kind: "document", docType: "web", source: "aiTask" });
    expect(second.result.text).toContain("웹 문서 초안을 받았어요");
  });

  test("a long screen document is sent whole up to the limit, and says when it was cut", async () => {
    const text = "가".repeat(SOURCE_MAX + 10);
    const out = await buildAiTaskTurn({ ...base, mode: { revise: { from: "screen", document: { title: "긴 문서", content: text } } }, message: "다듬어 줘" }, deps);
    const file = out.aiTask.files.find((f) => f.role === "source");
    expect(file.text).toContain("(여기서 잘렸어요: 전체");
    expect(file.text.length).toBeLessThan(SOURCE_MAX + 100);
    expect(out.text).toContain("지금 문서 파일은 길어서");
  });
});
