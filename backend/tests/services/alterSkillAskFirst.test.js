import { topicAsk, topicAskRule } from "../../src/services/alterSkillAskFirst.js";

const turn = { what: "활동", writeMode: "create", sourceText: "", attachments: [] };
const reply = { text: "<<<ASK>>>\n- 무엇에 관한 설문인지\n<<<END_ASK>>>", skill: "activity-draft", provider: "p", modelName: "m", tokenUsage: null };

describe("주제 없는 만들기 요청은 먼저 묻는다", () => {
  test("모델이 물으면 초안 없이 되묻기 카드로 끝난다", () => {
    expect(topicAskRule({}, turn)).toContain("무엇에 관한 활동인지");
    const out = topicAsk({}, turn, reply);
    expect(out).toMatchObject({ skill: "activity-draft", draft: null, ask: { allowText: true } });
    expect(out.text).toContain("- 무엇에 관한 설문인지");
    expect(topicAsk({}, turn, { ...reply, text: "<<<JSON>>>{}<<<END>>>" })).toBeNull();
  });
  test("이미 물었거나, 다듬기거나, 자료가 있으면 묻지 않는다", () => {
    for (const [context, over] of [[{ askAnswered: true }, {}], [{}, { writeMode: "refine" }], [{}, { sourceText: "자료" }], [{}, { attachments: [{ key: "a" }] }]]) {
      expect(topicAskRule(context, { ...turn, ...over })).toBe("");
      expect(topicAsk(context, { ...turn, ...over }, reply)).toBeNull();
    }
  });
});
