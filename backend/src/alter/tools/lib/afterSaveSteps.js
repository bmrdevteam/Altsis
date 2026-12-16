/**
 * 저장 뒤 할 일은 쓰기 도구 인자로 먼저 받는다(계획 3단계, 2026-12-16).
 *
 * 전에는 카드를 낸 뒤 모델이 따로 defer_steps를 불러야 했고, 잊으면 사용자 말에서 「추가하고 …」「저장되면 …」을
 * 정규식으로 뽑아 도구 표로 단계를 지었다(#866 3차, #1122). 정규식은 늘 말이 모자랐고(리마인더 「만든 뒤에 목록 보여 줘」는
 * 표에 없어 단계 없이 끝남), 모델은 카드 전에 목록을 미리 읽었다.
 * 이제 모든 쓰기 도구의 모델용 인자에 next_steps 칸이 있다(defineTool이 붙임, 도구마다 고치지 않음). 첫 쓰기를 부를 때
 * 그 요청의 남은 일을 함께 적고, 카드가 만들어지면 서버가 core/stepPlan.js buildPlan으로 검증해 카드에 붙인다.
 * quote는 사용자 자신의 말 안에 있어야 하고, 쓰기 단계는 이어 갈 때 새 확인 카드를 받는다(자동 승인 없음).
 */

import { buildPlan, ownWords, planStatusLines, STEP_LIMIT } from "../../core/stepPlan.js";
import { keepFlags, stepsOf } from "./separateCards.js";
import { evaluateSkillAccess } from "../../policy/skillGate.js";
import { setPlan } from "../../skills/confirmationStore.js";
import { afterSaveActions, quoteCarries, showsOnly } from "../../routing/rules/afterSave.js";

/** 쓰기 도구 인자에서 남은 일 칸의 이름. 도구 자신의 입력(zod)에는 없고 모델에게만 보인다. */
export const NEXT_KEY = "next_steps";

/**
 * 모델에게 보이는 칸. 늘 채우게(required) 두고, 남은 일이 없으면 빈 배열이다. 빠뜨려도 막지 않는다.
 * 쓰는 법(무엇을 적고 quote는 사용자 말 그대로)은 시스템 프롬프트 맨 앞 한 문장이 한 번 말한다. 이 칸은 모든 쓰기 도구에 붙어
 * 설명을 여기 두면 도구 수만큼 되풀이된다(6단계: 보드 턴 스키마 약 330자 × 쓰기 도구 수).
 */
const NEXT_SCHEMA = {
  type: "array",
  maxItems: STEP_LIMIT,
  description: "저장 뒤 이어 할 일, 없으면 []",
  items: { type: "object", properties: { tool: { type: "string" }, quote: { type: "string" } }, required: ["tool", "quote"] },
};

/** 쓰기 도구의 모델용 인자에 남은 일 칸을 붙인다. */
export const withNextSteps = (parameters) => ({
  ...parameters,
  properties: { ...(parameters?.properties || {}), [NEXT_KEY]: NEXT_SCHEMA },
  required: [...(parameters?.required || []), NEXT_KEY],
});

/**
 * 모델 인자에서 남은 일 칸을 떼어 도구 입력만 돌려준다. 남은 일은 ctx.nextSteps에 {tool, purpose, quote} 모양으로 둔다
 * (목적은 사용자 말). 쓰기 호출마다 새로 정한다.
 */
export const splitNextSteps = (raw, ctx) => {
  const has = raw && typeof raw === "object" && !Array.isArray(raw) && NEXT_KEY in raw;
  const { [NEXT_KEY]: list, ...input } = has ? raw : { ...(raw || {}) };
  const next = (Array.isArray(list) ? list : [])
    .filter((one) => one && typeof one === "object")
    .map((one) => ({ tool: String(one.tool ?? "").trim(), purpose: String(one.quote ?? "").trim(), quote: String(one.quote ?? "").trim() }));
  if (ctx && typeof ctx === "object") ctx.nextSteps = next;
  return has ? input : raw;
};

/** 남은 일 가운데 공개하라는 일이 있는가("만들고 공개로 바꿔 줘"). 그러면 새 글은 비공개 초안으로 만든다. */
export const publishesLater = (ctx) => (ctx?.nextSteps || []).some((step) => afterSaveActions(step.quote).publish);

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
 * 카드를 낸 뒤 부른다. 쓰기 인자로 받은 남은 일을 카드에 계획으로 붙였으면 모델에게 줄 한 문장, 아니면 "".
 * 이어 하는 턴(planRef)이면 새로 짓지 않는다(그 턴은 이미 계획 안의 한 단계다). 앞 쓰기가 이미 계획을 붙였으면 두지만,
 * 단계마다 따로 승인하라고 해서 붙인 쓰기 단계(#1364, lib/separateCards.js)는 앞에 두고 이번 남은 일을 뒤에 잇는다.
 */
export const attachNextSteps = async (ctx, findTool) => {
  const turn = ctx?.writeTurn;
  const steps = ctx?.nextSteps || [];
  if (!steps.length || !turn?.issued || !turn.cardId || turn.planRef || (turn.plan && !turn.separate)) return "";
  // findTool은 쓰기 도구만 안다. 다시 읽기 단계의 읽기 도구는 등록부에서 찾는다(도구 정의가 다 읽힌 뒤라 순환 없음).
  const { getTool } = await import("../registry.js");
  const lookup = (name) => findTool(name) || getTool(name);
  const earlier = turn.separate ? stepsOf(turn.plan) : [];
  const built = buildPlan({ steps: [...earlier, ...steps], own: ownWords(ctx), toolKind: kindWith(ctx, lookup), isShow: showsOnly, fits: quoteCarries });
  if (!built.ok) return ` 남은 일은 카드에 붙이지 않았습니다: ${built.message}`;
  if (earlier.length) built.plan.steps = keepFlags(turn.plan, built.plan.steps);
  await setPlan(ctx.academyId, turn.cardId, built.plan);
  turn.plan = built.plan;
  ctx.nextSteps = [];
  const waiting = built.plan.steps.filter((one) => one.status === "pending").length;
  const skipped = built.plan.steps.filter((one) => one.status === "skipped");
  const notice = skipped.length ? ` 이어 하지 않는 일이 있습니다. 답에서 사용자에게 알리세요: ${planStatusLines({ steps: skipped }).join(" / ")}` : "";
  return ` 남은 일 ${waiting}개를 카드에 붙였습니다. 사용자가 카드를 누르면 저장 뒤에 이어 합니다. 지금 그 일을 하거나 미리 읽지 말고, 다시 요청하라고 하지 마세요.${notice}`;
};
