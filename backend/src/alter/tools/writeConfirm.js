/**
 * 쓰기 도구의 두 단계. 모델이 부르면 제안 카드만 만들고, 사용자가 확인을 누르면 실행한다.
 * 실행 직전에 접근을 다시 보고 입력을 다시 검증한다. 카드는 한 번만 쓰인다(dispatch의 spend).
 */

import { AlterError, toPublicAlterError } from "../core/errors.js";
import { resolveAlterContext } from "../policy/access.js";
import { actorFromAlterCtx, evaluateSkillAccess, flagsForTurn } from "../policy/skillGate.js";
import { logger } from "../../log/logger.js";
import { isSchoolManager } from "../../utils/schoolManager.js";
import { actorIdOf, issueCard, noteDispatch } from "../skills/confirmationStore.js";
import { describeInputIssue } from "./lib/inputIssue.js";

const writeTools = new Map();

export const registerWriteTool = (tool) => {
  writeTools.set(tool.name, tool);
};

/**
 * 쓰기 도구의 실행 전 확인 카드. 검증을 마친 입력을 카드에 두고, 확인을 누르면 그 입력으로 한 번만 실행한다.
 */
const issueWriteConfirmation = async ({ ctx, toolName, title, summary, input, pin }) => {
  const academyId = ctx?.academyId;
  const role = ctx?.skillGate?.actor?.role || "";
  const request = String(ctx?.message || summary || "").trim();
  const card = await issueCard({
    academyId,
    ctx,
    skillId: toolName,
    stage: "before_execute",
    request,
    summary,
    title,
    payload: {
      kind: "tool",
      input,
      role,
      seasonId: ctx?.seasonId || "",
      // 카드를 만들 때 본 대상의 상태. 누를 때 달라졌으면 도구가 저장하지 않는다.
      ...(pin ? { pin } : {}),
    },
  });
  await noteDispatch({
    academyId,
    userId: actorIdOf(ctx),
    role,
    skillId: toolName,
    kind: "write",
    decision: "propose",
    reasonCode: "before_execute",
    confirmationId: card.id,
    conversationId: ctx?.conversationId || "",
    query: request,
  });
  return card;
};

/** 모델이 부르는 쪽. 저장하지 않는다. */
export const proposeWrite = async (tool, ctx, rawInput) => {
  if (ctx?.mode && ctx.mode !== "chat") {
    return { summary: "예약·이벤트 실행에서는 저장하지 않습니다.", error: "FORBIDDEN", readOnly: true };
  }
  const parsed = tool.input.safeParse(rawInput || {});
  if (!parsed.success) {
    return { summary: describeInputIssue(parsed.error), error: "INVALID_INPUT", readOnly: true };
  }
  // 화면은 한 답에 카드 하나만 보여 준다. 두 번째 카드를 만들면 첫 카드는 누를 수 없게 된다.
  if (ctx?.writeTurn?.issued) {
    return {
      summary: "확인 카드는 한 번에 하나만 만듭니다. 먼저 만든 카드를 처리한 뒤 나머지를 다시 요청해 달라고 안내하세요.",
      error: "ONE_CARD_PER_TURN",
      readOnly: true,
    };
  }
  const plan = await tool.propose(ctx, parsed.data);
  if (plan?.error) {
    // redo는 실행 고리가 모델을 한 번 되돌릴 때 쓰는 표시다(alterAgentProtocol). 쓰기 도구의 돌려보내기에도 그대로 넘긴다.
    return {
      summary: plan.summary || "요청을 처리할 수 없습니다.",
      error: plan.error,
      readOnly: true,
      ...(plan.redo ? { redo: true } : {}),
    };
  }
  // propose가 코드로 정한 값(예: 학교 시간표의 방과 후 시작 시각)을 채운 input을 주면, 카드는 그 값을 보여 주고 그대로 저장한다.
  let input = parsed.data;
  if (plan?.input) {
    const filled = tool.input.safeParse(plan.input);
    if (!filled.success) return { summary: describeInputIssue(filled.error), error: "INVALID_INPUT", readOnly: true };
    input = filled.data;
  }
  const confirmation = await issueWriteConfirmation({
    ctx,
    toolName: tool.name,
    title: tool.label || tool.name,
    summary: plan.summary,
    input,
    pin: plan.pin,
  });
  if (ctx?.writeTurn) ctx.writeTurn.issued = true;
  return {
    // followUp은 카드에 싣지 않고 모델에게만 주는 다음 할 일이다(예: 상대에게 바뀐 시간 알리기).
    summary: `${plan.summary} 아직 저장하지 않았습니다. 확인 카드를 누르면 저장됩니다.${plan.followUp ? ` ${plan.followUp}` : ""}`,
    confirmation,
    readOnly: true,
  };
};

/** 확인 카드를 누른 뒤. 카드는 이미 쓴 것으로 바뀌어 있다. */
export const commitWrite = async ({ academyId, user, record }, deps = {}) => {
  const tool = writeTools.get(record?.skillId);
  if (!tool) return { ok: false, code: "NOT_FOUND", message: "실행할 작업을 찾을 수 없습니다." };
  const seasonId = record.payload?.seasonId || "";
  let access;
  try {
    access = await (deps.resolveAccess || resolveAlterContext)(academyId, user, seasonId, {
      runner: "chat",
      skipQuota: true,
      // 학생 모드의 쓰기는 아래 게이트가 studentAllowed로 다시 거른다.
      allowStudent: true,
    });
  } catch (err) {
    const status = Number(err?.status) || 500;
    const code = status === 404 ? "NOT_FOUND" : status === 403 ? "FORBIDDEN" : "INVALID";
    return { ok: false, code, message: toPublicAlterError(err).message };
  }
  // 목록을 만들 때와 같은 역할·플래그 판정을 실행 직전에 다시 본다.
  const gate = evaluateSkillAccess({
    actor: actorFromAlterCtx({
      user,
      registration: access?.registration,
      isSchoolManager: isSchoolManager(user, access?.school?._id),
    }),
    // 카드를 만든 뒤 학기가 닫혔어도 여기서 막힌다.
    flags: flagsForTurn(access?.academy, access?.season, access?.school),
    chip: null,
    capability: tool.meta,
    phase: "execute",
  });
  if (gate.decision === "deny") {
    return { ok: false, code: "FORBIDDEN", message: gate.userMessage || "권한이 없습니다." };
  }
  if (!access?.school?._id) {
    return { ok: false, code: "NOT_FOUND", message: "학교를 찾을 수 없어 저장하지 못했습니다." };
  }
  const parsed = tool.input.safeParse(record.payload?.input || {});
  if (!parsed.success) {
    return { ok: false, code: "INVALID", message: describeInputIssue(parsed.error) };
  }
  const ctx = {
    academyId,
    user,
    seasonId,
    school: access?.school || null,
    schoolId: String(access.school._id),
    mode: "chat",
  };
  try {
    const done = await tool.commit(ctx, parsed.data, { pin: record.payload?.pin });
    // refresh: 저장 뒤 화면이 다시 읽어야 할 범위(예: "calendarSettings"). 열린 화면이 새 값을 보이게 한다.
    const refresh = typeof done?.refresh === "string" ? done.refresh : "";
    return { ok: true, text: done?.summary || "저장했습니다.", ...(refresh ? { refresh } : {}) };
  } catch (err) {
    if (!(err instanceof AlterError)) logger.error(`alter write commit ${tool.name}: ${err?.message}`);
    return {
      ok: false,
      code: "INVALID",
      message: err instanceof AlterError ? err.message : "저장하지 못했습니다. 다시 요청해 주세요.",
    };
  }
};

/**
 * dispatch가 카드를 쓴 것으로 바꾼 뒤 부른다. 취소면 저장하지 않는다.
 * 접근 확인은 테스트에서 writeDeps.current로 바꿔 끼울 수 있다.
 */
export const redeemWrite = async ({ academyId, actorId, user, record, action }, deps = {}) => {
  const audit = (decision, reasonCode) =>
    noteDispatch({
      academyId,
      userId: actorId,
      role: record.payload?.role || "",
      skillId: record.skillId,
      kind: "write",
      decision,
      reasonCode,
      confirmationId: record.id,
      query: record.request,
    });
  if (action === "cancel") {
    await audit("cancel", "CANCEL");
    return { ok: true, cancelled: true, skillId: record.skillId };
  }
  const done = await commitWrite({ academyId, user, record }, writeDeps.current || deps);
  await audit(done.ok ? "execute" : "deny", done.ok ? "ALLOW" : done.code || "FAILED");
  // 카드는 이미 썼다. 화면 기록도 쓴 카드로 바꾸도록 알린다.
  if (!done.ok) return { ...done, spent: true };
  return {
    ok: true,
    text: done.text || "",
    skillId: record.skillId,
    applied: true,
    ...(done.refresh ? { refresh: done.refresh } : {}),
  };
};

/** 테스트 전용: 확인 시점의 접근 확인을 바꿔 끼운다. */
export const writeDeps = { current: null };
