/**
 * 확인 카드 뒤에 이어 할 단계 적기(#866). "글 쓰고 공개로 바꿔 줘"처럼 한 요청에 저장 뒤 할 일이 더 있으면,
 * 쓰기 카드를 낸 같은 턴에 남은 단계를 적어 카드에 붙인다. 카드를 누르면 턴이 끝나 뒤 단계를 할 모델이 없었다(#787).
 *
 * 이 도구는 아무것도 저장하지 않는다. 계획은 모델이 만든 믿을 수 없는 데이터라 core/stepPlan.js가
 * 형식·단계 수·사용자 말 근거를 검증하고, 쓰기·읽기 구분은 도구 정의로 서버가 정한다.
 * 쓰기 단계는 이어 갈 때 새 확인 카드를 받는다. 자동 승인은 없다.
 */

import { z } from "zod";
import { evaluateSkillAccess } from "../../policy/skillGate.js";
import { quoteCarries, showsOnly } from "../../routing/rules/afterSave.js";
import { buildPlan, ownWords, planStatusLines, STEP_LIMIT } from "../../core/stepPlan.js";
import { setPlan } from "../../skills/confirmationStore.js";
import { defineTool } from "../defineTool.js";
import { chatOnly } from "../lib/chatOnly.js";
import { keepFlags, stepsOf } from "../lib/separateCards.js";
import { getTool } from "../registry.js";

const step = z
  .object({
    tool: z.string().trim().min(1).max(64).describe("쓸 도구"),
    purpose: z.string().trim().min(2).max(80).describe("할 일 한 줄"),
    quote: z.string().trim().min(2).max(80).describe("이 단계를 시킨 사용자 말 그대로"),
  })
  .strict();

/** 지금 사용자가 쓸 수 있는 도구면 그 종류, 아니면 null. 권한은 이어 갈 때 다시 본다. */
const kindFor = (ctx) => (name) => {
  const tool = getTool(name);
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

export default defineTool({
  name: "defer_steps",
  label: "남은 단계 적기",
  activity: "저장 뒤에 할 일을 적는 중",
  description: `쓰기 카드를 낸 뒤, 같은 요청의 저장 뒤 할 일을 ${STEP_LIMIT}개까지 적습니다. 카드를 누르면 이어 합니다.`,
  input: z.object({ steps: z.array(step).min(1).max(STEP_LIMIT) }).strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  promptHints: [
    "요청에 저장 뒤 할 일(만든 글·일정 보여 주기·고치기·옮기기·공개)이 더 있으면 쓰기 카드 뒤에 defer_steps로 적고, 그 단계는 지금 하지 않습니다.",
  ],
  // 보드 글·일정 갈래 턴에만 싣는다. 저장 뒤 이어 할 일이 생기는 곳이다(#787 글 공개, #866 재검증: 일정 추가 뒤 옮기기).
  include: (deps = {}) => chatOnly(deps) && Array.isArray(deps.work) && ["board", "form", "schedule"].some((one) => deps.work.includes(one)),
  async handler(ctx, raw = {}) {
    // 남은 단계를 이어 하는 턴은 이미 계획 안의 한 단계다. 그 안에서 새 계획을 만들지 않는다(#866 2차).
    if (ctx?.writeTurn?.planRef) {
      return { summary: "남은 단계를 이어 하는 중입니다. 이 단계 하나만 하고 새 계획은 적지 않습니다.", error: "IN_RESUME", readOnly: true };
    }
    const cardId = ctx?.writeTurn?.cardId;
    if (!ctx?.writeTurn?.issued || !cardId) {
      return {
        summary: "확인 카드가 아직 없습니다. 첫 저장의 쓰기 도구를 먼저 부르고, 그 뒤에 남은 단계를 적으세요.",
        error: "NO_CARD",
        readOnly: true,
      };
    }
    // 보여 주기만 시키는 단계는 읽기다. 쓰기 도구를 적었어도 이어 할 때 저장하지 않는다(#1177).
    // 따로 승인해 달라고 해 미리 붙인 새 쓰기 단계(#1364)는 지우지 않고 앞에 둔다.
    const earlier = ctx.writeTurn.separate ? stepsOf(ctx.writeTurn.plan) : [];
    const built = buildPlan({ steps: [...earlier, ...(raw.steps || [])], own: ownWords(ctx), toolKind: kindFor(ctx), isShow: showsOnly, fits: quoteCarries });
    if (!built.ok) return { summary: built.message, error: built.code, readOnly: true };
    if (earlier.length) built.plan.steps = keepFlags(ctx.writeTurn.plan, built.plan.steps);
    await setPlan(ctx.academyId, cardId, built.plan);
    // 같은 턴에 카드를 다시 만들면(함께 담기) 새 카드에도 계획이 붙는다(writeConfirm issueWriteConfirmation).
    ctx.writeTurn.plan = built.plan;
    const waiting = built.plan.steps.filter((one) => one.status === "pending").length;
    const skipped = built.plan.steps.filter((one) => one.status === "skipped");
    return {
      summary: [
        `남은 단계 ${waiting}개를 확인 카드에 붙였습니다. 사용자가 카드를 누르면 저장 뒤에 이어 하고, 쓰기 단계는 새 확인 카드를 받습니다. 지금 그 단계를 하지 마세요.`,
        skipped.length ? `이어 하지 않는 단계가 있습니다. 답에서 사용자에게 알리세요: ${planStatusLines({ steps: skipped }).join(" / ")}` : "",
      ]
        .filter(Boolean)
        .join(" "),
      display: "저장 뒤에 할 일을 적어 둠",
      readOnly: true,
    };
  },
});
