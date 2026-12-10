/**
 * One skill gate for live chat and eval.
 * Order: student, academy flag, role, chip, then confirmation.
 * Flags apply to every role, including owner.
 */

import { resolveSkillMeta } from "../core/skillMeta.js";
import { recordSkillAudit } from "../skills/auditPort.js";

const FLAG_LABEL = {
  webSearchEnabled: "웹 검색",
  imageGenEnabled: "이미지 생성",
  alterEventTriggersEnabled: "이벤트 예약",
  alterDmEnabled: "Alter 1:1 메시지",
  alterGoogleCalendarEnabled: "구글 캘린더 연결",
  alterExternalMcpEnabled: "외부 MCP 서버 연결",
  alterGoogleDriveEnabled: "구글 드라이브 연결",
};

const OPEN_CHIPS = new Set(["", "chat", "agent"]);

const batchim = (label) => {
  const last = String(label || "").charCodeAt(String(label || "").length - 1);
  if (!last || last < 0xac00 || last > 0xd7a3) return "이";
  return (last - 0xac00) % 28 === 0 ? "가" : "이";
};

/** 주제 조사: 받침이 있으면 "은", 없으면 "는" (양식은, 평가는). */
const topicParticle = (label) => (batchim(label) === "가" ? "는" : "은");

const ROLE_LABEL = {
  owner: "학원 소유자",
  admin: "관리자",
  manager: "매니저",
  teacher: "선생님",
  student: "학생",
};

/** 누가 쓸 수 있는지 적는다. "허용된 역할만"으로는 누구에게 부탁할지 알 수 없다. */
const roleMessage = (meta) => {
  const title = meta.title || "이 기능";
  const who = meta.requiredRoles.map((role) => ROLE_LABEL[role]).filter(Boolean);
  if (!who.length) return `${title}${topicParticle(title)} 이 계정으로 사용할 수 없습니다.`;
  return `${title}${topicParticle(title)} ${who.join("·")}만 사용할 수 있습니다.`;
};

const flagLabel = (flags) => {
  const names = (flags || []).map((flag) => FLAG_LABEL[flag] || "이 기능");
  if (names.length <= 1) return names[0] || "이 기능";
  return names.join("·");
};

const deny = (reasonCode, userMessage, nextAction) => ({
  decision: "deny",
  reasonCode,
  userMessage,
  nextAction,
  stage: null,
});

const allow = () => ({
  decision: "allow",
  reasonCode: "ALLOW",
  userMessage: "",
  nextAction: null,
  stage: null,
});

/**
 * @param {object} [ctx]
 */
export const actorFromAlterCtx = (ctx = {}) => {
  const auth = String(ctx.user?.auth || "");
  const registrationRole = String(ctx.registration?.role || "");
  const schoolManager = ctx.isSchoolManager === true || auth === "admin" || auth === "manager";
  let role = "member";
  if (auth === "owner") role = "owner";
  else if (auth === "admin") role = "admin";
  else if (schoolManager) role = "manager";
  else if (registrationRole === "teacher") role = "teacher";
  else if (registrationRole === "student" || auth === "student") role = "student";
  return {
    auth,
    registrationRole,
    role,
    student: role === "student",
    schoolManager,
  };
};

export const flagsFromAcademy = (academy = {}) => ({
  webSearchEnabled: academy?.webSearchEnabled === true,
  imageGenEnabled: academy?.imageGenEnabled === true,
  alterEventTriggersEnabled: academy?.alterEventTriggersEnabled === true,
  alterStudentModeEnabled: academy?.alterStudentModeEnabled === true,
  alterDmEnabled: academy?.alterDmEnabled === true,
  alterGoogleCalendarEnabled: academy?.alterGoogleCalendarEnabled === true,
  alterExternalMcpEnabled: academy?.alterExternalMcpEnabled === true,
  alterGoogleDriveEnabled: academy?.alterGoogleDriveEnabled === true,
});

/**
 * 학원 플래그에 학기 상태를 더한다. 활성화되지 않은 학기(isActivated가 false: 지난 학기, 아직 열지 않은 학기)는
 * 읽기만 한다(사용자 결정 2026-12-09).
 * 학기를 모르면 막지 않는다.
 */
export const flagsForTurn = (academy = {}, season = null) => ({
  ...flagsFromAcademy(academy),
  seasonActive: season?.isActivated !== false,
});

export const buildSkillGate = (ctx = {}, skill = null) => ({
  actor: actorFromAlterCtx(ctx),
  flags: flagsForTurn(ctx.academy, ctx.season),
  chip: skill
    ? {
        id: skill.id,
        title: skill.name || skill.meta?.title || skill.id,
        allowedTools: skill.meta?.allowedTools || skill.tools || [],
      }
    : null,
});

const flagMessage = (meta, actor) => {
  const label = flagLabel(meta.requiredFlags);
  const particle = batchim(label);
  const off = `이 학원은 ${label}${particle} 꺼져 있습니다. 학원 소유자가 AI 설정에서 켤 수 있습니다.`;
  if (actor?.role === "owner") return off;
  return `${off} 플랫폼 관리자에게 활성화를 요청할 수 있습니다.`;
};

const chipMessage = (chip) => {
  const title = String(chip?.title || "선택한").trim() || "선택한";
  return `지금은 '${title}' 스킬로 제한된 대화라 이 기능은 실행하지 않았습니다. 칩을 해제하거나 다른 칩을 선택해 주세요.`;
};

/**
 * @param {{ actor?: object, flags?: object, chip?: object|null, capability?: object, phase?: "list"|"execute" }} input
 */
export const evaluateSkillAccess = ({
  actor = {},
  flags = {},
  chip = null,
  capability = {},
  phase = "execute",
} = {}) => {
  const meta = resolveSkillMeta(capability || {});
  if (actor?.student && meta.studentAllowed !== true) {
    return deny("STUDENT_DENIED", "이 기능은 학생 계정에서 사용할 수 없습니다.", "none");
  }
  // 학생의 저장은 학원 소유자가 학생 모드를 켰을 때만.
  if (actor?.student && meta.kind === "write" && flags?.alterStudentModeEnabled !== true) {
    return deny("STUDENT_DENIED", "이 기능은 학생 계정에서 사용할 수 없습니다.", "none");
  }
  if (meta.kind === "write" && flags?.seasonActive === false) {
    return deny(
      "SEASON_READ_ONLY",
      "활성화되지 않은 학기(지난 학기나 아직 열지 않은 학기)에서는 Alter가 조회만 합니다. 저장·수정은 지금 활성화된 학기를 고른 뒤 해 주세요.",
      "none"
    );
  }
  for (const flag of meta.requiredFlags) {
    if (flags?.[flag] !== true) {
      return deny(
        "FLAG_OFF",
        flagMessage(meta, actor),
        actor?.role === "owner" ? "enable_flag" : "ask_platform_admin"
      );
    }
  }
  if (meta.requiredRoles.length && !meta.requiredRoles.includes(actor?.role)) {
    return deny("ROLE_DENIED", roleMessage(meta), "none");
  }
  const chipId = String(chip?.id || "");
  if (chipId && !OPEN_CHIPS.has(chipId)) {
    const allowed = new Set([chipId, ...(chip.allowedTools || [])]);
    if (!allowed.has(meta.id)) {
      return deny("CHIP_SCOPE", chipMessage(chip), "clear_chip");
    }
  }
  if (meta.channel === "dispatch" && meta.confirmation !== "none" && phase === "execute") {
    return {
      decision: "needs_confirmation",
      reasonCode: "CONFIRMATION_REQUIRED",
      userMessage: "",
      nextAction: "confirm",
      stage: meta.confirmation === "both" ? "before_execute" : "before_apply",
    };
  }
  return allow();
};

export const allowListedTool = (tool, skillGate) => {
  if (!skillGate) return true;
  return (
    evaluateSkillAccess({
      actor: skillGate.actor,
      flags: skillGate.flags,
      chip: skillGate.chip,
      capability: tool?.meta,
      phase: "list",
    }).decision === "allow"
  );
};

const noteToolDecision = async (tool, skillGate, serverCtx, args, decision) => {
  if (decision.decision !== "allow" && decision.decision !== "deny") return;
  await recordSkillAudit({
    academyId: serverCtx?.academyId,
    userId: String(serverCtx?.user?._id || ""),
    role: skillGate?.actor?.role || "",
    skillId: tool?.meta?.id || tool?.name || "",
    kind: tool?.meta?.kind || "",
    decision: decision.decision === "deny" ? "deny" : "execute",
    reasonCode: decision.reasonCode,
    query: tool?.name === "web_search" ? args?.query : "",
    conversationId: serverCtx?.conversationId || "",
    costEstimate: tool?.meta?.costTier === "high" ? 1 : 0,
  });
};

export const guardToolExecute = (tool, skillGate) => {
  if (!skillGate || !tool || typeof tool.execute !== "function") return tool;
  const execute = tool.execute.bind(tool);
  return {
    ...tool,
    async execute(serverCtx, args) {
      const decision = evaluateSkillAccess({
        actor: skillGate.actor,
        flags: skillGate.flags,
        chip: skillGate.chip,
        capability: tool.meta,
        phase: "execute",
      });
      await noteToolDecision(tool, skillGate, serverCtx, args, decision);
      if (decision.decision === "deny") {
        const err = new Error(decision.userMessage);
        err.gateDenial = true;
        err.code = decision.reasonCode;
        throw err;
      }
      return execute(serverCtx, args);
    },
  };
};
