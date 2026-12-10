/**
 * Dispatch channel. Executors and the confirmation store are registered
 * from the HTTP boot path so this file does not import domain services.
 */

import { redeemConfirmation, spentConfirmation } from "../core/confirmation.js";
import { planDispatch } from "../policy/dispatchPlan.js";
import { redeemWrite } from "../tools/writeConfirm.js";
import { getCapability } from "./catalog.js";
import {
  actorIdOf,
  issueCard,
  loadRecord,
  noteDispatch,
  registerConfirmationPort,
  resetConfirmationStore,
  spendRecord,
} from "./confirmationStore.js";

const executors = new Map();

export const registerDispatchExecutor = (skillId, fn) => {
  if (typeof fn === "function") executors.set(String(skillId), fn);
};

export { registerConfirmationPort };

export const resetDispatchState = () => {
  executors.clear();
  resetConfirmationStore();
};

const issue = issueCard;

const REQUEST_PREVIEW_CHARS = 300;

/** 확인을 누르면 실행할 요청문을 카드에 그대로 보여 준다(모델이 고쳐 쓴 요청일 수 있다). */
const requestPreview = (request) => {
  const text = String(request || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  const cut = text.length > REQUEST_PREVIEW_CHARS ? `${text.slice(0, REQUEST_PREVIEW_CHARS)}…` : text;
  return `\n실행할 요청: 「${cut}」`;
};

const proposalText = (capability, stage, request) => {
  const title = capability?.title || "초안";
  const asked = requestPreview(request);
  if (stage === "before_execute" || stage === "propose_execute") {
    return `${title} 작업은 실행 전에 확인이 필요합니다. 진행할까요?${asked}`;
  }
  return `${title} 스킬로 초안을 만들 수 있습니다. 진행할까요?${asked}`;
};

/**
 * 화면에 반영할 초안이 있을 때만 반영 확인 카드를 붙인다.
 * 이미지와 점검 결과는 채팅에 보이는 것으로 끝나므로 반영할 곳이 없다.
 */
export const hasApplicableDraft = (draft) =>
  Boolean(draft) && typeof draft === "object" && draft.kind !== "image";

const runExecutor = async ({ academyId, ctx, capability, request, role }) => {
  const exec = executors.get(capability.id);
  if (!exec) {
    return {
      text: "이 스킬 실행기가 아직 연결되지 않았습니다.",
      draft: null,
      confirmation: null,
      executed: false,
    };
  }
  const result = await exec({
    academyId,
    user: ctx?.user,
    seasonId: ctx?.seasonId || ctx?.pageContext?.seasonId,
    context: ctx?.pageContext || {},
    message: request,
    academy: ctx?.academy,
    mode: "chat",
  });
  const summary = result?.text || "초안을 만들었습니다. 확인 후 반영해 주세요.";
  const applicable = hasApplicableDraft(result?.draft);
  const card = applicable
    ? await issue({
        academyId,
        ctx,
        skillId: capability.id,
        stage: "before_apply",
        request,
        summary,
        title: capability.title,
        payload: { request, role: role || "" },
      })
    : null;
  const draft = applicable ? { ...result.draft, confirmationId: card.id } : null;
  await noteDispatch({
    academyId,
    userId: actorIdOf(ctx),
    role: role || "",
    skillId: capability.id,
    kind: capability.kind,
    decision: "execute",
    reasonCode: "ALLOW",
    confirmationId: card?.id || "",
    conversationId: ctx?.conversationId || "",
    costEstimate: capability.costTier === "high" ? 1 : 0,
    query: request,
  });
  return {
    text: summary,
    draft,
    review: result?.review || null,
    images: Array.isArray(result?.images) ? result.images : [],
    confirmation: card,
    executed: true,
  };
};

/**
 * Propose or run one dispatch skill. A proposal does not call the executor.
 */
export const dispatchTurn = async ({ skillId, request, skillGate, ctx, academyId } = {}) => {
  const id = String(skillId || "").trim();
  const capability = getCapability(id);
  const academy = academyId || ctx?.academyId;
  if (!capability || capability.channel !== "dispatch") {
    return {
      text: "요청한 기능을 찾지 못했습니다.",
      draft: null,
      confirmation: null,
      executed: false,
    };
  }
  const plan = planDispatch({
    actor: skillGate?.actor,
    flags: skillGate?.flags,
    chip: skillGate?.chip,
    capability,
  });
  if (plan.decision === "deny") {
    await noteDispatch({
      academyId: academy,
      userId: actorIdOf(ctx),
      role: skillGate?.actor?.role || "",
      skillId: id,
      kind: capability.kind,
      decision: "deny",
      reasonCode: plan.reasonCode,
      query: String(request || ctx?.message || ""),
    });
    return {
      text: plan.userMessage,
      draft: null,
      confirmation: null,
      executed: false,
      reasonCode: plan.reasonCode,
    };
  }
  const asked = String(request || ctx?.message || "").trim();
  if (!plan.executeNow) {
    const text = proposalText(capability, plan.stage, asked);
    const card = await issue({
      academyId: academy,
      ctx,
      skillId: id,
      stage: plan.stage,
      request: asked,
      summary: text,
      title: capability.title,
      payload: {
        request: asked,
        role: skillGate?.actor?.role || "",
        seasonId: ctx?.seasonId || "",
        pageContext: ctx?.pageContext || null,
      },
    });
    await noteDispatch({
      academyId: academy,
      userId: actorIdOf(ctx),
      role: skillGate?.actor?.role || "",
      skillId: id,
      kind: capability.kind,
      decision: "propose",
      reasonCode: plan.stage,
      confirmationId: card.id,
      conversationId: ctx?.conversationId || "",
      costEstimate: capability.costTier === "high" ? 1 : 0,
      query: asked,
    });
    return { text, draft: null, confirmation: card, executed: false };
  }
  return runExecutor({
    academyId: academy,
    ctx,
    capability,
    request: asked,
    role: skillGate?.actor?.role || "",
  });
};

/**
 * Spend a card. proceed runs the executor once. apply does not write domain data.
 */
export const redeemDispatch = async ({
  academyId,
  actorId,
  user,
  confirmationId,
  action,
} = {}) => {
  const record = await loadRecord(academyId, confirmationId);
  const redeemed = redeemConfirmation(record, { actorId, action });
  if (!redeemed.ok) return redeemed;
  if (!(await spendRecord(academyId, redeemed.next))) return spentConfirmation();
  if (record.payload?.kind === "tool") {
    return redeemWrite({ academyId, actorId, user, record, action });
  }
  if (action === "cancel" || action === "apply") {
    await noteDispatch({
      academyId,
      userId: actorId,
      role: record.payload?.role || "",
      skillId: record.skillId,
      kind: getCapability(record.skillId)?.kind || "",
      decision: action,
      reasonCode: action === "apply" ? "APPLY" : "CANCEL",
      confirmationId: record.id,
      query: record.request,
    });
    if (action === "cancel") return { ok: true, cancelled: true, skillId: record.skillId };
    return { ok: true, applied: true, skillId: record.skillId };
  }
  const capability = getCapability(record.skillId);
  if (!capability) return { ok: false, code: "NOT_FOUND", message: "스킬을 찾을 수 없습니다." };
  const ctx = {
    academyId,
    user,
    seasonId: record.payload?.seasonId || "",
    pageContext: record.payload?.pageContext || {},
    school: record.schoolId ? { _id: record.schoolId } : undefined,
  };
  const ran = await runExecutor({
    academyId,
    ctx,
    capability,
    request: record.request,
    role: record.payload?.role || "",
  });
  if (!ran.executed) {
    return { ok: false, code: "NO_EXECUTOR", message: ran.text };
  }
  return {
    ok: true,
    text: ran.text,
    draft: ran.draft,
    review: ran.review || null,
    images: ran.images || [],
    confirmation: ran.confirmation,
    skillId: record.skillId,
  };
};

/** Chip path already ran the executor. Attach the apply card only. */
export const attachApplyConfirmation = async ({
  academyId,
  actorId,
  schoolId,
  skillId,
  request,
  draft,
  summary,
} = {}) => {
  const card = await issue({
    academyId,
    ctx: { user: { _id: actorId }, school: schoolId ? { _id: schoolId } : undefined },
    skillId,
    stage: "before_apply",
    request,
    summary: summary || "초안을 확인한 뒤 반영해 주세요.",
    title: getCapability(skillId)?.title || skillId,
    payload: { request },
  });
  return {
    confirmation: card,
    draft: draft ? { ...draft, confirmationId: card.id } : draft,
  };
};
