/**
 * 업무 스킬 하나의 정의(2026-12-12 업무 흐름 스킬).
 *
 * 전에는 한 업무가 네 군데 흩어져 있었다: 갈래 정규식(routing/rules/intent.js BOARD_WORK_FAMILIES), 화면 갈래(PAGE_FAMILIES),
 * 도구 include, 도구 notFor. 그래서 업무 흐름(대상 확정 → 꼭 읽기 → 카드 → 저장 뒤 확인)은 모델이 매번 정했고,
 * 도구가 없는 동작은 모델이 비슷한 큰 동작으로 바꾸거나 없는 메뉴를 지어냈다(#825 양식 대신 보드 복제, #831 없는 고정 메뉴).
 * 업무 스킬은 그 업무를 한 곳에 둔다:
 *  - family: 이번 턴에 실을 도구 갈래 이름(도구 include의 wantsBoardWork가 본다)
 *  - when: 이 업무를 말하는 낱말(정규식). 말에 나오면 갈래를 연다(넓게 잡는다: 놓치면 할 수 있는 일을 못 한다고 답한다)
 *  - pages: 말하지 않아도 이 갈래를 싣는 화면(pageType). "board"는 보드·활동 화면 전부(boardId·formId가 있는 화면 포함)
 *  - flow: 이 업무의 단계. 이번 말이 이 업무를 말할 때만 한 줄로 턴 앞 사실에 싣는다(화면만으로는 싣지 않아 고정 비용이 늘지 않는다)
 *  - cannot: Alter와 도구가 하지 않는 일(routing/rules/notFor.js 꼴 { asks, unless?, say, label }). say에는 실제 화면 위치만 적는다.
 *    label은 동작 표(actions.js)에 적을 짧은 이름(예: "양식 삭제")
 *  - tools: 이 업무 도구 이름(설명·검사용. 도구는 include로 갈래를 본다)
 *  - quietWhen(pageContext, message): 이 화면에서는 말에 when 낱말이 있어도 이 업무를 열지 않는다(예: 보드 화면의
 *    「양식」은 관리자 양식이 아니라 화면의 활동, core/formScreen.js #1353 #1412). 화면 갈래(pages)는 그대로다
 */

import { normalizeNotFor } from "../../routing/rules/notFor.js";

const ID_RE = /^[a-z][a-z0-9-]{0,63}$/;
const FAMILY_RE = /^[a-z][A-Za-z]{0,31}$/;

export const defineWorkSkill = (spec = {}) => {
  const id = String(spec.id || "");
  if (!ID_RE.test(id)) throw new Error(`업무 스킬 id가 올바르지 않습니다: ${spec.id}`);
  const family = String(spec.family || "");
  if (!FAMILY_RE.test(family)) throw new Error(`${id} family가 올바르지 않습니다: ${spec.family}`);
  if (!(spec.when instanceof RegExp)) throw new Error(`${id} when은 정규식이어야 합니다.`);
  if (spec.when.global || spec.when.sticky) throw new Error(`${id} when에 g·y 표시를 쓰지 않습니다(test가 lastIndex를 남김).`);
  const name = String(spec.name || "").trim();
  if (!name) throw new Error(`${id} name이 비었습니다.`);
  const flow = String(spec.flow || "").trim();
  if (flow.includes("\n")) throw new Error(`${id} flow는 한 줄이어야 합니다.`);
  // scope: open_work 설명에 갈래 이름과 함께 적는 한 줄 범위. 이름이 비슷한 다른 일과 헷갈리는 갈래만 쓴다
  // (admin-tools r5: 「기록 양식」 요청에 모델이 관리자 양식 갈래 formAdmin을 열었다).
  const scope = String(spec.scope || "").trim();
  if (scope.includes("\n")) throw new Error(`${id} scope는 한 줄이어야 합니다.`);
  const pages = (Array.isArray(spec.pages) ? spec.pages : []).map(String);
  const tools = (Array.isArray(spec.tools) ? spec.tools : []).map(String);
  const cannot = Array.isArray(spec.cannot) ? spec.cannot : [];
  if (spec.quietWhen !== undefined && typeof spec.quietWhen !== "function") throw new Error(`${id} quietWhen은 함수여야 합니다.`);
  const cannotLabels = cannot.map((row, index) => {
    const label = String(row?.label || "").trim();
    if (!label) throw new Error(`${id} cannot[${index}].label이 비었습니다(동작 표에 적을 짧은 이름).`);
    return label;
  });
  return Object.freeze({
    id,
    name,
    family,
    when: spec.when,
    pages,
    flow,
    ...(scope ? { scope } : {}),
    tools,
    ...(spec.quietWhen ? { quietWhen: spec.quietWhen } : {}),
    // routing/rules/notFor.js가 도구와 같은 꼴로 읽는다(notForNote가 실린 도구와 켜진 업무 스킬을 함께 본다).
    notFor: normalizeNotFor(id, cannot),
    cannotLabels: Object.freeze(cannotLabels),
  });
};
