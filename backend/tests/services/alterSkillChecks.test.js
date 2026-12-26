import { checkSkillDraft, screenEvidence } from "../../src/services/alterSkillChecks.js";

const academy = { aiProvider: "openai", aiModel: "gpt-4o-mini", aiApiKey: "sk-test" };
const user = { _id: "u1", userId: "t1", userName: "교사" };
const env = (message, context = {}) => ({ academyId: "test", academy, user, school: { schoolName: "시험중" }, context, message });

const deps = (reply) => {
  const calls = [];
  return {
    calls,
    generateText: async (req) => {
      calls.push(req);
      return { text: reply, tokenUsage: { promptTokens: 100, candidatesTokens: 20, totalTokens: 120 } };
    },
    logAIUsage: () => {},
  };
};

describe("스킬 공통 검사 층(계획 5단계)", () => {
  test("검토할 본문이 없는 초안(응답 칸·학습계획서)은 그대로", async () => {
    const result = { skill: "form-response-draft", text: "응답 초안", draft: { kind: "form-response", byField: { a: "값" } }, tokenUsage: { totalTokens: 10 } };
    const d = deps("{}");
    expect(await checkSkillDraft(env("기안 써 줘"), result, d)).toBe(result);
    expect(d.calls).toHaveLength(0);
  });

  test("요청에 없는 날짜를 쓴 문서는 검토로 고치고, 검토 비용을 이 턴에 더한다", async () => {
    const content = "# 진로 설명회 안내\n\n학부모님께 알려 드립니다. 진로 설명회를 12월 30일 오후 2시에 강당에서 엽니다. 신청은 12월 26일까지 담임 선생님께 문자로 해 주세요. 참가비는 5,000원입니다.";
    const fixed = content.replace(" 참가비는 5,000원입니다.", "");
    const d = deps(JSON.stringify({ fixes: 1, notes: ["참가비 지움"], content: fixed }));
    const result = { skill: "document-draft", text: "안내문 초안", draft: { kind: "document", title: "진로 설명회 안내", content }, tokenUsage: { totalTokens: 1000 } };
    const out = await checkSkillDraft({ ...env("진로 설명회 안내문 써 줘. 12월 30일 오후 2시 강당, 신청은 12월 26일까지 담임에게 문자로"), now: new Date("2026-12-20T03:00:00Z") }, result, d);
    expect(d.calls).toHaveLength(1);
    // 에이전트 초안과 같은 손질: 날짜에 그해 달력의 요일이 붙는다.
    expect(out.draft.content).toBe(fixed.replace("12월 30일 ", "12월 30일(수) ").replace("12월 26일까지", "12월 26일(토)까지"));
    expect(out.tokenUsage.totalTokens).toBe(1120);
  });

  test("주말 날짜를 답에서 짚고, 사용자가 주말이라고 말했으면 짚지 않는다", async () => {
    const content = "# 학년 협의 회의록\n\n겨울방학 과제는 독서 두 권으로 통일합니다. 방학식은 2027년 1월 9일(토) 3교시 후에 합니다.\n\n## 결정 사항\n\n- 겨울방학 과제는 학년 전체가 같은 기준으로 냅니다.\n- 독서 두 권을 읽고 기록을 남기는 것으로 합니다.\n- 방학식은 3교시 수업을 마친 뒤에 시작합니다.";
    const run = (message) => checkSkillDraft({ ...env(message), now: new Date("2026-12-26T03:00:00Z") }, { skill: "document-draft", text: "만들었습니다.", draft: { kind: "document", writeMode: "create", title: "학년 협의 회의록", content }, tokenUsage: null }, deps('{"fixes":0}'));
    expect((await run("학년 협의 회의록 써 줘. 겨울방학 과제 독서 두 권으로 통일. 방학식 1월 9일 3교시 후")).text).toContain("주말에 잡힌 날짜");
    expect((await run("학년 협의 회의록 써 줘. 겨울방학 과제 독서 두 권으로 통일. 방학식 1월 9일 토요일 3교시 후")).text).toBe("만들었습니다.");
  });

  test("에이전트 초안과 같이 틀린 요일을 고치고, 틀린 합계는 검토에 넘기고 남으면 알린다", async () => {
    const table = "| 품명 | 수량 | 단가 | 금액 |\n|---|---|---|---|\n| 비커 | 2 | 1,000원 | 3,000원 |";
    const content = `# 실험 준비물 정리\n\n2027년 1월 4일(화)까지 준비합니다. 과학실에서 쓸 비커 2개를 1,000원에 삽니다.\n\n${table}`;
    const request = `1월 4일까지 비커 2개 1,000원에 사는 준비물 정리 문서. 금액 3,000원`;
    const result = { skill: "document-draft", text: "만들었습니다.", draft: { kind: "document", writeMode: "create", title: "실험 준비물 정리", content }, tokenUsage: null };
    const d = deps('{"fixes":0}');
    const now = new Date("2026-12-26T03:00:00Z");
    const out = await checkSkillDraft({ ...env(request), now }, result, d);
    expect(d.calls[0].messages[0].content).toContain("<wrong>");
    expect(out.draft.content).toContain("1월 4일(월)");
    expect(out.text).toContain("확인할 것:");
    const refined = await checkSkillDraft({ ...env(request), now }, { ...result, draft: { ...result.draft, writeMode: "refine" } }, deps('{"fixes":0}'));
    expect(refined.draft.content).toBe(content);
    expect(refined.text).toContain("요일이 달력과 다름");
  });

  test("부탁한 분량을 벗어난 문서는 센 값을 검토에 넘기고, 남으면 알린다", async () => {
    const content = `# 갑신정변\n\n${"가나다라마바사아자차".repeat(40)}`;
    const result = { skill: "document-draft", text: "만들었습니다.", draft: { kind: "document", writeMode: "create", title: "갑신정변", content }, tokenUsage: null };
    const d = deps('{"fixes":0}');
    const out = await checkSkillDraft(env("갑신정변 읽기 자료 300자쯤으로 써 줘"), result, d);
    expect(d.calls[0].messages[0].content).toContain("부탁한 분량은 300자인데 쓴 글은 400자입니다");
    expect(out.text).toContain("부탁한 분량은 300자인데");
  });

  test("화면이 준 자료는 검토의 근거로 넘긴다", () => {
    expect(screenEvidence({ sourceText: " 금액 186,000원 ", attachments: [{ text: "영수증 3장" }, { key: "x" }] })).toEqual(["금액 186,000원", "영수증 3장"]);
  });
});
