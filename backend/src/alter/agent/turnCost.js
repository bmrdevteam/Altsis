/**
 * 턴 비용 기록. 모델 호출마다 어느 단계에서 입력·출력 토큰을 얼마나 썼는지 숫자만 남긴다(사용자 글 없음).
 * 측정 화면이 문제마다 이 목록을 기록해, 한 번 쓰는 턴이 왜 3 Alt를 넘는지(도구 정의·답 다시 쓰기·검사 호출)를 나눠 본다.
 */
import { addUsage, asUsage } from "../core/usage.js";

/** 한 턴에 적는 호출 수 상한. 고리가 헛돌아도 기록이 커지지 않게. */
export const MAX_COST_ROWS = 40;

const lengthOf = (value) => {
  if (value == null) return 0;
  if (typeof value === "string") return value.length;
  try {
    return JSON.stringify(value).length;
  } catch {
    return 0;
  }
};

/**
 * 모델에 보낸 입력의 글자 수를 셋으로 나눈다: 지시(sys)·도구 정의(tools)·대화(msgs, 도구 결과 포함).
 * 토큰은 제공자가 합으로만 주므로, 어느 몫이 입력을 키우는지 이 비율로 본다(글자 수라 원문은 남지 않는다).
 */
export const inputParts = (turn) =>
  turn && typeof turn === "object"
    ? { sys: lengthOf(turn.systemInstruction), tools: lengthOf(turn.tools), msgs: lengthOf(turn.messages) }
    : null;

const namesOf = (turn) => (Array.isArray(turn?.tools) ? turn.tools.map((tool) => tool?.name).filter(Boolean) : []);

/**
 * @param {{ active?: () => string }} stageTrace createStageTrace 결과(지금 도는 단계 이름)
 * @returns {{ add: (usage: object|null, turn?: object, model?: string) => void, usage: () => object|null, base: () => object|null, reported: (nested: object|null) => object|null, rows: () => object[] }}
 */
export const createTurnCost = (stageTrace) => {
  let total = null;
  let base = null; // 학원 모델로 쓴 몫. 승급 모델 호출(model 꼬리표)은 그 모델 이름으로 따로 기록된다(agent/draftUpgrade.js).
  const rows = [];
  // turn: 그 호출에 보낸 것({ systemInstruction, tools, messages }). 도구 수·이름과 몫별 글자 수만 적는다.
  const add = (raw, turn = null, model = "") => {
    total = addUsage(total, raw);
    if (!model) base = addUsage(base, raw);
    const usage = asUsage(raw);
    if (!usage || rows.length >= MAX_COST_ROWS) return;
    rows.push({
      stage: typeof stageTrace?.active === "function" ? stageTrace.active() : "",
      in: usage.promptTokens,
      out: usage.candidatesTokens + usage.thoughtsTokens,
      // 입력 중 제공자 캐시에서 읽은 토큰. 같은 앞부분(지시·도구 정의)을 다시 보낼 때 실제 요금이 줄어든 몫이다.
      ...(usage.cachedTokens ? { cached: usage.cachedTokens } : {}),
      // 실린 도구 이름: 측정 요약이 「실렸지만 그 턴에 안 부른 도구」를 세어 어느 정의가 헛실리는지 본다.
      ...(Array.isArray(turn?.tools) ? { tools: turn.tools.length } : {}),
      ...(namesOf(turn).length ? { names: namesOf(turn) } : {}),
      ...(turn ? { chars: inputParts(turn) } : {}),
      ...(model ? { model } : {}),
    });
  };
  return { add, usage: () => total, base: () => base, reported: (nested) => addUsage(total, nested), rows: () => rows.slice() };
};

/** 도구 안에서 쓴 모델 비용(스킬 실행기 등)은 한 줄로 더한다. */
export const withNestedCost = (rows, nested) => {
  const usage = asUsage(nested);
  if (!usage || !usage.totalTokens) return rows;
  const cached = usage.cachedTokens ? { cached: usage.cachedTokens } : {};
  return [...rows, { stage: "tools", in: usage.promptTokens, out: usage.candidatesTokens + usage.thoughtsTokens, ...cached }].slice(0, MAX_COST_ROWS + 1);
};
