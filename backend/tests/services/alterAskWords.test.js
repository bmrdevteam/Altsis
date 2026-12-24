/**
 * 시스템이 만든 되묻기 카드(계획 카드·챗봇의 모드 넘김 카드)의 고정 글과 화면 대응표의 계약(#2728).
 * 대응표: frontend/src/layout/navbar/alterUi/serverWords.json의 askWord(사전 alter:askWord.* — 글자는 tools/__tests__/panelWords.test.js가 본다).
 */
import { readFileSync } from "fs";
import { join } from "path";
import { PLAN_GO, PLAN_QUESTION, planCardResult, planGoFrom } from "../../src/alter/agent/agentPlan.js";
import { HANDOFF_LABEL, HANDOFF_QUESTION, handoffAsk, turnMessage } from "../../src/routes/alterTurnSkill.js";

const words = JSON.parse(readFileSync(join(process.cwd(), "../frontend/src/layout/navbar/alterUi/serverWords.json"), "utf8"));

describe("시스템이 만든 되묻기 카드(계획·모드 넘김)의 고정 글(#2728)", () => {
  // 이 글은 화면에 보이면서 **다음 요청을 읽는 표시**이기도 하다. 서버는 글자 그대로 보내고(누르면 서버로 오는 값도 그 글자),
  // 화면이 보이는 이름만 대응표(askWord)로 바꾼다. 서버 글이 바뀌었는데 대응표가 그대로면 영어 화면에 한국어가 다시 보인다.
  test("서버의 물음·단추 글이 대응표에 있고, 카드 id가 화면이 시스템 카드로 알아보는 머리로 시작한다", () => {
    const plan = planCardResult({ steps: [{ purpose: "공지 글 올리기", tool: "write_post", quote: "공지 올려 줘" }], reads: [] }, null).ask;
    const handoff = handoffAsk();
    expect(plan.id).toMatch(/^plan-/);
    expect(handoff.id).toMatch(/^handoff-/);
    expect(words.askWord[PLAN_QUESTION]).toBe("planQuestion");
    expect(words.askWord[PLAN_GO]).toBe("planGo");
    expect(words.askWord[HANDOFF_QUESTION]).toBe("handoffQuestion");
    expect(words.askWord[HANDOFF_LABEL]).toBe("handoffGo");
    // 보내는 글자는 그대로다: 물음은 고정 글로 시작하고, 단추 값은 고정 글이다.
    expect(plan.question.startsWith(`${PLAN_QUESTION}\n1. `)).toBe(true);
    expect(plan.options.map((option) => option.label)).toEqual([PLAN_GO]);
    expect(handoff.question).toBe(HANDOFF_QUESTION);
    expect(handoff.options.map((option) => option.label)).toEqual([HANDOFF_LABEL]);
    // 「진행」·「에이전트로」를 누른 다음 요청을 서버가 그 글자로 읽는다.
    const history = [{ role: "user", content: "공지 올려 줘" }, { role: "assistant", content: `${plan.question}\n\n[보인 보기] ${PLAN_GO}(ref ${plan.options[0].ref})` }];
    expect(planGoFrom(PLAN_GO, history)?.request).toBe("공지 올려 줘");
    expect(planGoFrom("Go ahead", history)).toBeNull();
    expect(turnMessage("chat", HANDOFF_LABEL, [{ role: "user", content: "일정 넣어 줘" }, { role: "assistant", content: HANDOFF_QUESTION }])).toBe("일정 넣어 줘");
  });
});
