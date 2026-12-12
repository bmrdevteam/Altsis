/**
 * 에이전트 고리의 멈춤 규칙(2026-12-12, 이음오피스 agent-core 루프 계약에서 가져옴).
 *
 * 전에는 한도(maxToolSteps)에 닿을 때까지 돌고 결과에는 capped 참·거짓만 남았다. 저가 모델이 같은 호출을
 * 되풀이하거나 실패하는 호출을 이어 가도 한도까지 모델을 다시 불러 비용만 늘었고(#705 결재 대기 3번 → 19단계),
 * 측정에서는 "왜 끝까지 못 갔는지"를 셀 수 없었다.
 * 이 파일은 규칙만 갖는다(순수 함수). runAgentLoop가 호출·턴마다 알려 주고, 멈추면 done의 stop에 까닭을 남긴다.
 *  - same_call: 같은 도구를 같은 인자로 SAME_CALL_LIMIT번째 부르려 하면 실행하지 않고 멈춘다.
 *  - all_failed: 부른 호출이 모두 실패한 턴이 FAILED_TURN_LIMIT번 이어지면 멈춘다.
 *  - step_limit: 도구 단계 한도에 닿았다(전과 같은 capped).
 */

export const SAME_CALL_LIMIT = 3;
export const FAILED_TURN_LIMIT = 3;

export const STOP_RULES = Object.freeze({
  SAME_CALL: "same_call",
  ALL_FAILED: "all_failed",
  STEP_LIMIT: "step_limit",
});

/** 멈춘 뒤 마지막 답을 쓰게 할 때 시스템 지시 끝에 붙이는 말. 사용자에게 보이지 않는다. */
export const stopNote = (stop) => {
  if (stop?.rule === STOP_RULES.SAME_CALL)
    return "같은 도구를 같은 인자로 되풀이해 고리를 멈췄습니다. 도구를 더 부르지 말고, 지금까지 확인한 것과 아직 못 한 것을 사용자에게 짧게 말하세요.";
  if (stop?.rule === STOP_RULES.ALL_FAILED)
    return "도구 호출이 이어서 모두 실패해 고리를 멈췄습니다. 도구를 더 부르지 말고, 무엇이 되지 않았는지와 사용자가 화면에서 할 수 있는 길을 짧게 말하세요.";
  return "";
};

/**
 * 한 번의 실행(runAgentLoop 한 번)에 하나 만든다.
 * @param {(args: object) => string} keyOf 인자를 순서와 무관한 문자열로 바꾸는 함수
 */
export const createLoopGuard = (keyOf = (args) => JSON.stringify(args || {})) => {
  const calls = new Map();
  let failedTurns = 0;
  let stop = null;
  return {
    /** 실행하기 전에 부른다. 멈춰야 하면 stop을 돌려주고(실행하지 않음), 아니면 null. */
    beforeCall(name, args) {
      if (stop) return stop;
      const key = `${name}:${keyOf(args || {})}`;
      const count = (calls.get(key) || 0) + 1;
      calls.set(key, count);
      if (count >= SAME_CALL_LIMIT) stop = { rule: STOP_RULES.SAME_CALL, tool: String(name || ""), count };
      return stop;
    },
    /** 도구를 부른 턴이 끝날 때. results는 [{ name, failed }]. 멈춰야 하면 stop. */
    afterTurn(results = []) {
      if (stop) return stop;
      const rows = Array.isArray(results) ? results : [];
      if (!rows.length) return null;
      if (rows.every((row) => row?.failed)) failedTurns += 1;
      else failedTurns = 0;
      if (failedTurns >= FAILED_TURN_LIMIT) {
        stop = { rule: STOP_RULES.ALL_FAILED, tool: String(rows[rows.length - 1]?.name || ""), count: failedTurns };
      }
      return stop;
    },
    /** 단계 한도에 닿았을 때. 앞서 멈춘 까닭이 있으면 그것을 둔다. */
    capped(toolSteps) {
      if (!stop) stop = { rule: STOP_RULES.STEP_LIMIT, tool: "", count: Number(toolSteps) || 0 };
      return stop;
    },
    get stop() {
      return stop;
    },
  };
};
