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

/** "저장되면", "추가가 끝나면", "만든 뒤에", "그다음", "이어서" 같은 순서 말. 이 뒤가 저장 뒤 할 일이다. */
const AFTER_CUE =
  /(?:저장|추가|등록|생성)(?:이|가)?\s*(?:되면|끝나면|된\s*(?:뒤|후|다음)에?|하고\s*나(?:면|서)|한\s*(?:뒤|후|다음)에?)|만들어지면|만들고\s*나(?:면|서)|만든\s*(?:뒤|후|다음)에?|그\s*다음에?|그러고\s*나서|그\s*뒤에?|이어서/;
/** 순서 말 없이 "추가하고 30일로 옮겨 줘"·"글을 쓰고 공개로 바꿔 줘"처럼 만들기 뒤에 바로 잇는 말. */
const AND_THEN = /(?:추가|등록|생성|만들|넣|쓰|작성|올리)(?:어|해|하)?고\s*[,，]?\s*/;

/** 만든 일정을 고치는 말과 지우는 말. 보여 달라는 말은 저장한 도구가 다시 읽어 싣는다(routing/rules/afterSave.js). */
const CHANGE = /(옮겨|옮기|이동|바꿔|바꾸|변경|수정|고쳐|고치|미뤄|미루|당겨|당기|늘려|줄여)/;
const REMOVE = /(지워|지우|삭제)/;

/** 저장 뒤 공개하라는 말("공개로 바꿔 줘"). 비공개·나중에·공개하지 말라는 말은 아니다. */
const PUBLISH = /^(?!.*(?:비공개|나중|이따|공개\s*(?:하지|말|안|않))).*(?<!비)공개/;

/** 처음 카드의 도구 → 저장 뒤 할 일을 맡는 도구. 일정과 보드 글 공개(#866). */
const FOLLOW = {
  create_calendar_event: [
    { test: REMOVE, tool: "delete_my_calendar_event", purpose: "저장한 일정 지우기" },
    { test: CHANGE, tool: "update_my_calendar_event", purpose: "저장한 일정 고치기" },
  ],
  // "글을 만들고 공개로 바꿔 줘": 비공개 초안 카드를 누른 뒤 공개는 새 확인 카드로 받는다(자동 공개 없음).
  write_post: [{ test: PUBLISH, tool: "write_post", purpose: "저장한 글 공개" }],
};

/** 사용자 말의 공개가 만든 뒤 단계인가("만들고 공개로 바꿔 줘"). 그러면 새 글은 비공개 초안으로 만든다. */
export const publishesAfterSave = (own) => PUBLISH.test(afterSaveClause(own));

const oneLine = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

/** 사용자 말에서 저장 뒤 할 일 구절. 없으면 "". 문장 끝에서 자르고 80자를 넘으면 쓰지 않는다. */
export const afterSaveClause = (own) => {
  const text = String(own || "");
  const cue = AFTER_CUE.exec(text) || AND_THEN.exec(text);
  if (!cue) return "";
  const rest = text.slice(cue.index + cue[0].length).replace(/^[\s,，.]+/, "");
  const clause = oneLine(rest.split(/[.!?\n。]/)[0]);
  return clause.length >= 2 && clause.length <= 80 ? clause : "";
};

/** 처음 도구와 구절로 정한 단계. 맞는 도구가 없으면 null. */
export const afterSaveStep = (firstTool, clause) => {
  const rule = (FOLLOW[firstTool] || []).find((one) => one.test.test(clause));
  return rule ? { tool: rule.tool, purpose: `${rule.purpose}: ${clause}`.slice(0, 80), quote: clause } : null;
};

/** 지금 사용자가 쓸 수 있는 쓰기 도구면 "write". 권한은 이어 갈 때 다시 본다. */
const kindWith = (ctx, findTool) => (name) => {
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
  const built = buildPlan({ steps: [step], own: ownWords(ctx), toolKind: kindWith(ctx, findTool) });
  if (!built.ok || built.plan.steps[0].status !== "pending") return "";
  await setPlan(ctx.academyId, turn.cardId, built.plan);
  turn.plan = built.plan;
  return ` 저장 뒤 할 일("${clause}")을 카드에 붙였습니다. 사용자가 카드를 누르면 이어서 새 확인 카드를 냅니다. 지금 그 단계를 하지 말고, 다시 요청하라고 하지 마세요.`;
};
