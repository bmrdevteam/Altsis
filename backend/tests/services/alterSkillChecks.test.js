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
    const out = await checkSkillDraft(env("진로 설명회 안내문 써 줘. 12월 30일 오후 2시 강당, 신청은 12월 26일까지 담임에게 문자로"), result, d);
    expect(d.calls).toHaveLength(1);
    expect(out.draft.content).toBe(fixed);
    expect(out.tokenUsage.totalTokens).toBe(1120);
  });

  test("화면이 준 자료는 검토의 근거로 넘긴다", () => {
    expect(screenEvidence({ sourceText: " 금액 186,000원 ", attachments: [{ text: "영수증 3장" }, { key: "x" }] })).toEqual(["금액 186,000원", "영수증 3장"]);
  });
});
