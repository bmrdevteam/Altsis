/**
 * 턴 안에서 늘 수 있는 도구 목록(#872·#1149). runAgentLoop가 쓴다.
 *
 * 이번 턴에 싣는 쓰기·업무 도구는 갈래(routing/routeTurn.js families)가 정한다. 갈래를 놓치면 그 도구가
 * 아예 없어 모델이 할 수 없다고 답했다(모델 라우터 보류 채점 갈래 누락 0.057, #1149 가두리 1번).
 * 그래서 모델이 open_work로 갈래를 열면 그 도구를 tools 배열 뒤에 더하고, 다음 모델 호출부터 도구 정의·
 * 시스템 프롬프트·이름 찾기가 새 목록을 쓴다. 이미 있는 도구를 빼거나 바꾸지는 않는다(더하기만).
 *
 * 확인 카드가 나온 뒤의 호출(afterCard)은 쓰기 도구와 이번 턴에 이미 부른 도구만 싣는다. 카드 뒤에 할 수 있는 일은
 * 같은 카드에 쓰기를 더하거나 답을 쓰는 것뿐이다: 되묻기는 막히고(CARD_THEN_ASK_NOTE), 저장 뒤 보여 주기·읽기는
 * next_steps와 카드 readBack이 맡는다. 그런데도 읽기 도구 정의를 다시 실어, 한 번 쓰는 턴의 답 한 줄을 쓰는 호출이
 * 첫 호출과 같은 약 16k 토큰을 썼다(2026-12-17 측정, 호출별 기록 agent/turnCost.js). 이미 부른 도구는 남겨 둬
 * 앞 호출 기록(함수 호출·결과)에 있는 이름이 정의에서 빠지지 않게 한다. 이름 찾기(byName)는 그대로 전체다.
 *
 * 먼저 볼 도구(mustRead)를 부른 뒤의 호출(afterReads)은 그 도구가 이미 읽는 도구(covers)를 싣지 않는다. 하루 정리를 읽은 뒤에
 * 할 일·학교 일정을 따로 읽어 모델 호출이 둘 더 들었다(2026-12-17 daybrief2 r2 db2-before-consult 5.83 Alt). 안내 글로만
 * 「따로 부르지 마세요」라고 두던 것을 도구 목록으로 지킨다. 이미 부른 도구는 남긴다(afterCard와 같은 까닭).
 * 먼저 볼 도구가 answerOnly(보여 달라고만 한 하루 정리)면 그 뒤에는 쓰기 도구도 싣지 않는다.
 *
 * @param {object[]} tools 턴의 도구 배열(같은 배열이 턴 중에 늘 수 있다)
 * @param {(tools: object[]) => string} buildSystem 도구 목록으로 시스템 프롬프트를 만든다
 * @returns {(() => { byName: Map<string, object>, systemBase: string, toolDefs: object[], list: object[] }) & { afterCard: (called: Set<string>) => object, afterReads: (called: Set<string>, mustRead?: object[]) => object }}
 */

import { modelSchema } from "../alter/tools/schema.js";

// 모델에게는 검사용 제약을 뺀 인자 모양을 보낸다(alter/tools/schema.js modelSchema). 검사는 실행할 때 zod가 한다.
const defsOf = (list) =>
  list
    .filter((tool) => tool?.name && tool.parameters)
    .map((tool) => ({ name: tool.name, description: tool.description, parameters: modelSchema(tool.parameters), ...(tool.everyTurn ? { everyTurn: true } : {}) })); // everyTurn은 캐시 자리 표시(anthropicCache.js), 모델에 보내지 않는다

/** 카드 뒤에도 싣는 도구: 읽기 전용이 아니거나 이번 턴에 이미 부른 것. */
export const keptAfterCard = (tool, called) => tool?.readOnly !== true || Boolean(called?.has?.(tool?.name));

/** 부른 먼저 볼 도구가 이미 읽는 도구 이름들(아직 부르지 않은 것만). */
export const coveredByReads = (called, mustRead = []) =>
  new Set(
    (Array.isArray(mustRead) ? mustRead : [])
      .filter((need) => need?.tool && called?.has?.(need.tool))
      .flatMap((need) => (Array.isArray(need.covers) ? need.covers : []))
      .filter((name) => !called.has(name))
  );

/** 부른 먼저 볼 도구가 「읽은 뒤에는 답만」(answerOnly)인지. 보여 달라고만 한 하루 정리가 그렇다. */
export const answerOnlyAfter = (called, mustRead = []) =>
  (Array.isArray(mustRead) ? mustRead : []).some((need) => need?.answerOnly && called?.has?.(need.tool));

/** 답만 쓰는 호출에 싣는 도구: 읽기 전용이거나 이번 턴에 이미 부른 것(앞 기록의 이름이 정의에서 빠지지 않게). */
export const keptAnswering = (tool, called) => tool?.readOnly === true || Boolean(called?.has?.(tool?.name));

export const liveToolSet = (tools, buildSystem) => {
  const list = Array.isArray(tools) ? tools : [];
  let seen = -1;
  const state = { byName: new Map(), systemBase: "", toolDefs: [], list };
  const view = () => {
    if (seen === list.length) return state;
    seen = list.length;
    state.byName = new Map(list.map((tool) => [tool.name, tool]));
    state.systemBase = buildSystem(list);
    state.toolDefs = defsOf(list);
    return state;
  };
  let cardKey = "";
  let card = null;
  const narrowed = (kept) => {
    const key = kept.map((tool) => tool.name).join(",");
    if (card && key === cardKey) return card;
    cardKey = key;
    card = { systemBase: buildSystem(kept), toolDefs: defsOf(kept), list: kept };
    return card;
  };
  view.afterCard = (called) => narrowed(list.filter((tool) => keptAfterCard(tool, called)));
  view.afterReads = (called, mustRead) => {
    const covered = coveredByReads(called, mustRead);
    const answerOnly = answerOnlyAfter(called, mustRead);
    if (!covered.size && !answerOnly) return view();
    return narrowed(list.filter((tool) => !covered.has(tool.name) && (!answerOnly || keptAnswering(tool, called))));
  };
  return view;
};
