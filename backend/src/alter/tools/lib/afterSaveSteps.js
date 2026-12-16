/**
 * 일정을 만든 뒤 할 일을 코드가 카드에 붙인다(#866 3차).
 *
 * "12/31에 일정 추가하고, 저장되면 제목을 바꿔 줘"에서 모델이 남은 단계(defer_steps)를 적지 않는 턴이 남았다
 * (2026-12-14 재검증: 제목 변경 4회 중 1회). 그때 답은 "카드를 누른 뒤 다시 요청해 주세요"로 사용자에게 되돌렸다.
 * 그래서 일정 만들기 카드를 낸 턴에 사용자 자신의 말에 "저장되면 …"·"추가하고 … 옮겨"가 있으면,
 * 그 뒤 구절을 단계 하나로 삼아 계획을 만든다. 모델이 나중에 defer_steps를 부르면 그 계획으로 바뀐다.
 *
 * 계획은 core/stepPlan.js buildPlan을 그대로 거친다: quote는 사용자 말 안에 있어야 하고, 쓰기 단계는
 * 이어 갈 때 새 확인 카드를 받는다(자동 승인 없음). 대상은 앞 카드가 저장한 일정 id다.
 */

import { buildPlan, ownWords } from "../../core/stepPlan.js";
import { evaluateSkillAccess } from "../../policy/skillGate.js";
import { setPlan } from "../../skills/confirmationStore.js";
import { afterSaveActions, afterSaveClause, afterSaveRequest } from "../../routing/rules/afterSave.js";

/**
 * 처음 카드의 도구 → 저장 뒤 할 일을 맡는 도구. 일정과 보드 글 공개·옮기기(#866 #1221), 지운 뒤 다시 읽기(#787).
 * 어떤 말이 지우기·고치기·공개인지는 routing/rules/afterSave.js가 정한다. 여기는 판정 결과를 도구로 바꾸기만 한다.
 */
const FOLLOW = {
  create_calendar_event: [
    { action: "remove", tool: "delete_my_calendar_event", purpose: "저장한 일정 지우기" },
    { action: "change", tool: "update_my_calendar_event", purpose: "저장한 일정 고치기" },
  ],
  // "글을 만들고 공개로 바꿔 줘": 비공개 초안 카드를 누른 뒤 공개는 새 확인 카드로 받는다(자동 공개 없음).
  // "글을 만든 뒤 그 글을 ○○ 보드로 이동해 줘": 모델이 남은 단계를 적지 않아 옮기기 카드가 나오지 않았다(#1221 재검증).
  // 고치기는 붙이지 않는다: "글 쓰고 날짜는 12일로 바꿔 줘"는 쓸 때 고쳐 쓰라는 말이기 쉽다.
  write_post: [
    { action: "publish", tool: "write_post", purpose: "저장한 글 공개" },
    { action: "move", tool: "write_post", purpose: "저장한 글 다른 보드로 옮기기" },
  ],
  // 지운 것은 다시 읽어 보여 줄 수 없다(카드 결과의 readBack이 없다). "그 글을 삭제하고 게시글 수를 다시 읽어서 알려 줘"의
  // 다시 읽기는 그 글이 있던 곳을 읽는 단계다. 모델이 단계를 적지 않고 "아직 확인되지 않았습니다"로 끝냈다(#787 4R).
  manage_post: [{ action: "show", tool: "read_board_posts", purpose: "보드 다시 읽기" }],
  delete_my_calendar_event: [{ action: "show", tool: "get_my_calendar", purpose: "일정 다시 읽기" }],
  // "복사하고 복사본의 1·2번 문항 순서를 바꿔 줘": 복제 카드를 누르면 턴이 끝나 고치기가 사라졌다(#1423 31R).
  // 대상은 복제 카드가 저장한 복사본 id다(원본을 고치지 않는다). 공개는 활동 설정으로 바꾼다.
  copy_activity: [
    { action: "publish", tool: "change_setting", purpose: "복사본 공개" },
    { action: "change", tool: "edit_activity", purpose: "복사본 고치기" },
  ],
};

/** 사용자 말의 공개가 만든 뒤 단계인가("만들고 공개로 바꿔 줘"). 그러면 새 글은 비공개 초안으로 만든다. */
export const publishesAfterSave = (own) => Boolean(afterSaveRequest(own)?.actions.publish);

export { afterSaveClause };

/** 처음 도구와 구절로 정한 단계. 맞는 도구가 없으면 null. */
export const afterSaveStep = (firstTool, clause) => {
  const actions = afterSaveActions(clause);
  const rule = (FOLLOW[firstTool] || []).find((one) => actions[one.action]);
  return rule ? { tool: rule.tool, purpose: `${rule.purpose}: ${clause}`.slice(0, 80), quote: clause } : null;
};

/** 지금 사용자가 쓸 수 있는 쓰기 도구면 "write". 권한은 이어 갈 때 다시 본다. */
export const kindWith = (ctx, findTool) => (name) => {
  const tool = findTool(name);
  if (!tool) return null;
  if (ctx?.skillGate) {
    const decision = evaluateSkillAccess({
      actor: ctx.skillGate.actor,
      flags: ctx.skillGate.flags,
      chip: ctx.skillGate.chip,
      capability: tool.meta,
      phase: "execute",
    });
    if (decision.decision === "deny") return null;
  }
  return tool.meta?.kind === "write" ? "write" : "read";
};

/**
 * 일정 만들기 카드를 낸 뒤 부른다. 계획을 붙였으면 모델에게 줄 한 문장, 아니면 "".
 * 이미 계획이 있거나(모델이 적음) 이어 하는 턴이면 아무것도 하지 않는다.
 */
export const attachAfterSave = async (ctx, firstTool, findTool) => {
  const turn = ctx?.writeTurn;
  if (!turn?.issued || !turn.cardId || turn.plan || turn.planRef) return "";
  const clause = afterSaveClause(ownWords(ctx));
  const step = clause ? afterSaveStep(firstTool, clause) : null;
  if (!step) return "";
  // findTool은 쓰기 도구만 안다. 다시 읽기 단계의 읽기 도구는 등록부에서 찾는다(도구 정의가 다 읽힌 뒤라 순환 없음).
  const stepTool = findTool(step.tool) || (await import("../registry.js")).getTool(step.tool);
  const lookup = (name) => (name === step.tool ? stepTool : findTool(name));
  const built = buildPlan({ steps: [step], own: ownWords(ctx), toolKind: kindWith(ctx, lookup) });
  if (!built.ok || built.plan.steps[0].status !== "pending") return "";
  await setPlan(ctx.academyId, turn.cardId, built.plan);
  turn.plan = built.plan;
  return ` 저장 뒤 할 일("${clause}")을 카드에 붙였습니다. 사용자가 카드를 누르면 이어서 새 확인 카드를 냅니다. 지금 그 단계를 하지 말고, 다시 요청하라고 하지 마세요.`;
};
