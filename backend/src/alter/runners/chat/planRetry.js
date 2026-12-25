/**
 * 「진행」 턴의 계획이 도구를 잘못 골랐을 때 한 번 더.
 *
 * 「진행」 턴에는 계획이 고른 도구만 싣는다. 계획이 틀리면 할 수 있는 일도 못 한다고 끝났다(2026-12-26 측정 setting-enroll-open:
 * 「수강신청 권한 열어 줘」의 계획이 학기 준비 도구를 골라, 설정 바꾸기 도구 없이 「그런 기능은 없습니다」로 답함). 답 끝 되돌림
 * (agent/cannotAnswer.js unusedWriteTools)도 실린 도구 안에서만 되돌려 빠져나오지 못한다. 그런 턴은 계획의 도구 목록을 버리고
 * 보통 턴처럼 요청이 여는 도구로 한 번만 다시 한다. 저장은 그대로 확인 카드로만 한다.
 */
import { addUsage } from "../../core/usage.js";
import { PLAN_CORE_TOOLS } from "../../agent/agentPlan.js";

/**
 * 사용자가 「진행」을 눌렀는데 계획한 도구를 하나도 부르지 않고 건넨 것 없이 끝났는가. 답의 말(「못 한다」)로 보지 않는다:
 * 위 측정의 「제가 열 수 없습니다」는 못 한다는 말 목록에 없었다. 물음으로 끝난 답은 사용자에게 물은 것이라 그대로 둔다.
 */
export const planDeadEnd = (result, tools) => {
  if (!result || result.draft || result.confirmation || result.ask) return false;
  const planned = new Set((tools || []).map((tool) => tool.name).filter((name) => !PLAN_CORE_TOOLS.includes(name)));
  if ((result.toolNames || []).some((name) => planned.has(name))) return false;
  return !String(result.text || "").trim().endsWith("?");
};

/** 다시 한 턴의 결과에 앞 시도의 비용을 더한다(측정과 사용량이 한 턴으로 센다). */
export const withFirstTry = (result, first) => {
  const usage = addUsage(first.tokenUsage || first.usage || null, result.tokenUsage || result.usage || null);
  return { ...result, tokenUsage: usage, usage, cost: [...(first.cost || []), ...(result.cost || [])] };
};

/** 계획 도구로 한 번, 막히면 요청이 여는 도구로 한 번. run(tools)은 tools가 없으면 보통 턴이다. */
export const runPlanned = async (run, tools, { go = false } = {}) => {
  const first = await run(tools);
  if (!go || !planDeadEnd(first, tools)) return first;
  return withFirstTry(await run(undefined), first);
};
