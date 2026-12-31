/**
 * Dispatch channel. Executors and the confirmation store are registered
 * from the HTTP boot path so this file does not import domain services.
 */

import { redeemConfirmation, spentConfirmation } from "../core/confirmation.js";
import { logger } from "../../log/logger.js";
import { toPublicAlterError } from "../core/errors.js";
import { particle } from "../core/particle.js";
import { asUsage } from "../core/usage.js";

import { planDispatch } from "../policy/dispatchPlan.js";
import { redeemWrite } from "../tools/writeConfirm.js";
import { recheckWrite } from "../tools/writeRecheck.js";
import { draftAppliesHere, getCapability } from "./catalog.js";
import { applyCardChoice } from "../core/cardChoice.js";
import { applyCardEdits } from "../core/cardEdits.js";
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
const contextResolvers = new Map();

export const registerDispatchExecutor = (skillId, fn) => {
  if (typeof fn === "function") executors.set(String(skillId), fn);
};

/**
 * 스킬이 일할 자리(문맥)를 서버가 찾는 함수. 실행기와 같이 부팅 경로에서 등록한다.
 * 규칙으로 바로 넘긴 턴, use_skill, 확인 카드 모두 dispatchTurn을 거치므로 한 곳에서 채우면 길이 갈리지 않는다.
 * 2026-12-11: 화면 밖 세특 초안 문맥을 use_skill 안에서만 채웠더니, 같은 말을 규칙이 바로 넘긴 턴은
 * 수업 id 없이 실행기에 닿아 "입력값을 확인해 주세요."로 끝났다.
 *
 * resolver({ ctx, request, hints }) →
 *   { ctx, note?, card?, usage? }  문맥을 채운 ctx와, 초안이 나왔을 때 답에 붙일 안내. card는 확인 카드에 보일 { text, details }
 *   { stop, ask?, told?, byDoc? }  실행하지 않고 사용자에게 할 말(어느 수업인지 묻기 등). ask가 있으면 되묻기 카드로, told면 그 글로
 *                   턴을 끝낸다. byDoc은 문서로 대신 쓸 까닭이다(tools/lib/draftPlace.js)
 *   null            손대지 않음
 */
export const registerDispatchContext = (skillId, fn) => {
  if (typeof fn === "function") contextResolvers.set(String(skillId), fn);
};

const savers = new Map();

/**
 * 초안을 저장하는 확인 카드를 만드는 함수(부팅 경로에서 등록). 없으면 초안은 "반영"(before_apply) 카드로 끝나고
 * 그 카드는 아무것도 저장하지 않는다. 2026-12-12: 세특 초안이 저장되지 않아 교사가 평가 화면에서 다시 저장해야 했다.
 * saver({ ctx, draft }) → { confirmation?, line }  confirmation이 있으면 그 쓰기 카드를 쓰고, line은 답에 붙인다.
 */
export const registerDispatchSaver = (skillId, fn) => {
  if (typeof fn === "function") savers.set(String(skillId), fn);
};

export { registerConfirmationPort };

export const resetDispatchState = () => {
  executors.clear();
  contextResolvers.clear();
  savers.clear();
  resetConfirmationStore();
};

const issue = issueCard;

/** 실행기가 꼭 읽는 화면 값이 없으면 사용자에게 할 말을, 있으면 ""를 돌려준다. */
export const missingContext = (capability, pageContext) => {
  const needs = Array.isArray(capability?.needs) ? capability.needs : [];
  const page = pageContext && typeof pageContext === "object" ? pageContext : {};
  const lacking = needs.filter((need) =>
    !String(need)
      .split("|")
      .some((key) => String(page[key] ?? "").trim())
  );
  if (!lacking.length) return "";
  const where = capability.needsWhere || "그 일을 하는 화면";
  return `${capability.title || "이"} 초안은 ${where}에서 만들 수 있습니다. 그 화면을 연 뒤 다시 말씀해 주세요.`;
};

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
 * 화면에 반영할 초안이 있을 때만 반영 확인 카드를 붙인다(스킬 메타의 confirmation이 none이면 붙이지 않는다).
 * 이미지와 점검 결과는 채팅에 보이는 것으로 끝나므로 반영할 곳이 없다.
 */
export const hasApplicableDraft = (draft) =>
  Boolean(draft) && typeof draft === "object" && draft.kind !== "image";

/** 등록된 저장 단계로 저장 카드를 만든다. 실패하면 null(반영 카드로 남는다). */
const saveCard = async ({ academyId, ctx, capability, draft }) => {
  const saver = savers.get(capability.id);
  if (!saver) return null;
  try {
    const saved = await saver({ ctx: { ...(ctx || {}), academyId }, draft });
    return saved && typeof saved === "object" ? saved : null;
  } catch {
    return null;
  }
};

const runExecutor = async ({ academyId, ctx, capability, request, role, note = "" }) => {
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
    seasonId: ctx?.place || ctx?.seasonId || ctx?.pageContext?.seasonId,
    context: ctx?.pageContext || {},
    message: request,
    academy: ctx?.academy,
    mode: "chat",
  });
  // 실행기가 쓰기 전에 물었으면(응답 초안의 빠진 사실) 되묻기 카드로 턴을 끝낸다. 재료 계약의 되묻기와 같은 모양이다.
  if (result?.ask) return { text: result.text, draft: null, confirmation: null, executed: false, reasonCode: "NEED_CONTEXT", ask: result.ask };
  const applicable = hasApplicableDraft(result?.draft);
  const saved = applicable ? await saveCard({ academyId, ctx, capability, draft: result.draft }) : null;
  const base = result?.text || "초안을 만들었습니다. 확인 후 반영해 주세요.";
  const tail = applicable ? `${note}${saved?.line || ""}` : "";
  const summary = tail && base.includes("\n") ? `${base}\n\n${tail.trim()}` : `${base}${tail}`; // 표나 목록으로 끝난 답의 마지막 줄에 저장 안내를 붙이지 않는다
  const card = saved?.confirmation
    ? saved.confirmation
    : applicable && capability.confirmation !== "none" && draftAppliesHere(capability.id, ctx?.pageContext) // 넣을 화면이 아니면 「반영」 카드를 내지 않는다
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
  const draft = applicable ? { ...result.draft, ...(card && { confirmationId: card.id }) } : null;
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
  });
  // 실행기가 쓴 토큰. 규칙으로 바로 넘긴 턴은 모델 고리를 거치지 않아 토큰이 0으로 남았다(2026-12-12 재측정 eval-seteuk-draft).
  const usage = asUsage(result?.tokenUsage || result?.usage);
  return {
    text: summary,
    draft,
    review: result?.review || null,
    images: Array.isArray(result?.images) ? result.images : [],
    confirmation: card,
    executed: true,
    ...(usage ? { usage } : {}),
  };
};

/**
 * Propose or run one dispatch skill. A proposal does not call the executor.
 */
export const dispatchTurn = async ({ skillId, request, skillGate, ctx: givenCtx, academyId, hints } = {}) => {
  let ctx = givenCtx;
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
    });
    return {
      text: plan.userMessage,
      draft: null,
      confirmation: null,
      executed: false,
      reasonCode: plan.reasonCode,
    };
  }
  let asked = String(request || ctx?.message || "").trim();
  let note = "", card = null, spent = null; // card: 다른 말과 표로 보일 확인 카드(그림), spent: 문맥을 찾으며 쓴 토큰
  const resolve = contextResolvers.get(id);
  if (resolve) {
    const found = await resolve({ ctx, request: asked, hints: hints || {} });
    if (found?.stop) {
      return { text: found.stop, draft: null, confirmation: null, executed: false, reasonCode: found.told ? "TOLD" : "NEED_CONTEXT", ...(found.ask ? { ask: found.ask } : {}), ...(found.byDoc ? { byDoc: found.byDoc } : {}) };
    }
    if (found?.ctx) ctx = found.ctx;
    if (found?.request) asked = found.request; // 되묻기 답이면 처음 요청과 합친 요청(formResponseDraftTarget.js)
    ({ note = "", card = null, usage: spent = null } = found || {});
  }
  const missing = missingContext(capability, ctx?.pageContext);
  if (missing) {
    return { text: missing, draft: null, confirmation: null, executed: false, reasonCode: "NEED_CONTEXT" };
  }
  if (!plan.executeNow) {
    const text = card?.text || proposalText(capability, plan.stage, asked);
    const confirmation = await issue({
      academyId: academy,
      ctx,
      skillId: id,
      stage: plan.stage,
      request: asked,
      summary: text,
      title: capability.title, details: card?.details,
      payload: {
        request: asked,
        role: skillGate?.actor?.role || "",
        seasonId: ctx?.place || ctx?.seasonId || "",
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
      confirmationId: confirmation.id,
      conversationId: ctx?.conversationId || "",
      costEstimate: capability.costTier === "high" ? 1 : 0,
    });
    return { text, draft: null, confirmation, executed: false, ...(spent ? { usage: spent } : {}) };
  }
  let ran;
  try {
    ran = await runExecutor({
      academyId: academy,
      ctx,
      capability,
      request: asked,
      role: skillGate?.actor?.role || "",
      note,
    });
  } catch (err) {
    // 요청·권한 문제(4xx)는 턴 전체를 오류로 끝내지 않고 이유를 말로 돌려준다. 모델·서버 오류는 그대로 올린다.
    const status = Number(err?.status) || 500;
    if (status < 400 || status >= 500) throw err;
    const { message } = toPublicAlterError(err);
    return {
      text: `${capability.title || "초안"}${particle(capability.title || "초안", "을/를")} 만들지 못했습니다. ${message}`,
      draft: null,
      confirmation: null,
      executed: false,
      reasonCode: "SKILL_REFUSED",
    };
  }
  return ran;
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
  choice, edits, timeZone,
} = {}) => {
  // 이미 쓴 카드의 저장을 다시 읽어 본다(#879). 저장하지 않는다.
  if (action === "recheck") return recheckWrite({ academyId, actorId, user, confirmationId });
  const record = await loadRecord(academyId, confirmationId);
  // 카드에서 고른 칸(공개 범위 등, core/cardChoice.js). 카드를 쓰기 전에 보기와 맞춰 본다.
  const picked = action === "proceed" ? applyCardChoice(record, choice) : { record };
  // 카드에서 고친 칸(받는 사람·보낼 글, core/cardEdits.js).
  const chosen = action === "proceed" && !picked.error ? applyCardEdits(picked.record, edits) : picked;
  if (chosen.error) return chosen.error;
  const redeemed = redeemConfirmation(record, { actorId, action });
  if (!redeemed.ok) return redeemed;
  if (!(await spendRecord(academyId, redeemed.next))) return spentConfirmation();
  if (record.payload?.kind === "tool") {
    return redeemWrite({ academyId, actorId, user, record: chosen.record, action });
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
    school: record.schoolId ? { _id: record.schoolId } : undefined, ...(timeZone ? { timeZone } : {}), // 저장 단계가 시각을 학교 시간대로 읽게(없으면 서울)
  };
  let ran;
  try {
    ran = await runExecutor({ academyId, ctx, capability, request: record.request, role: record.payload?.role || "" });
  } catch (err) {
    // 카드는 이미 썼다. 까닭을 대화에 남겨(spent) 화면이 하는 중으로 기다리지 않게 한다.
    logger.error(`alter confirmation run ${record.skillId}: ${err?.message}`);
    return { ok: false, code: "FAILED", spent: true, message: toPublicAlterError(err).message };
  }
  if (!ran.executed) {
    return { ok: false, code: "NO_EXECUTOR", spent: true, message: ran.text };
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
