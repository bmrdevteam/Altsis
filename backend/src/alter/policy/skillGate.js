/**
 * One skill gate for live chat and eval.
 * Order: student, academy flag, role, chip, then confirmation.
 * Flags apply to every role, including owner.
 */

import { particle } from "../core/particle.js";
import { resolveSkillMeta } from "../core/skillMeta.js";
import { withoutSeason } from "../core/withoutSeason.js";
import { recordSkillAudit } from "../skills/auditPort.js";
import { driveUsable } from "../../services/drive/usable.js";
import { normalizePlans } from "../../services/entitlement.js";

const FLAG_LABEL = {
  webSearchEnabled: "웹 검색",
  imageGenEnabled: "이미지 생성",
  alterEventTriggersEnabled: "이벤트 예약",
  alterDmEnabled: "Alter 1:1 메시지",
  alterDmReadEnabled: "Alter 1:1 메시지 읽기",
  boardUsable: "보드 기능",
  alterGoogleCalendarEnabled: "구글 캘린더 연결",
  alterExternalMcpEnabled: "외부 MCP 서버 연결",
  alterGoogleDriveEnabled: "구글 드라이브 연결",
  driveEnabled: "드라이브",
};

const OPEN_CHIPS = new Set(["", "chat", "agent"]);

/** 주제 조사: 받침이 있으면 "은", 없으면 "는" (양식은, 평가는). */
const topicParticle = (label) => particle(label, "은/는");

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

const seasonMessage = (meta) => {
  const title = meta.title || "이 기능";
  return `${title}${topicParticle(title)} 학기에 등록되어 있어야 쓸 수 있습니다. 이 학교에서 등록된 학기가 없습니다.`;
};

const staffMessage = (meta) => {
  const title = meta.title || "이 기능";
  return `${title}${topicParticle(title)} 학교 관리자만 사용할 수 있습니다.`;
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
  // 학기 없는 턴에는 이 학교 관리자인지만 본다. 계정 등급 매니저는 다른 학교의 관리자일 수 있다.
  const schoolManager = ctx.isSchoolManager === true || auth === "admin" || (auth === "manager" && !ctx.place);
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

/**
 * Alter 1:1 메시지는 채팅 화면과 같은 스위치를 따른다. 학원의 Alter 메시지 스위치만 보면, 채팅을 끈 학원·학교나
 * Shift 요금제가 없는 학원에서도 Alter로 메시지를 보낼 수 있었다(2026-12-11 실행 범위 점검).
 * 채팅 라우트(middleware/chat.js isChatEnabled)와 학교 기능 스위치(School.chatEnabled)와 같은 조건이다.
 * 학교를 모르면 학교 스위치는 막지 않는다.
 */
const chatUsable = (academy, school) => academy?.chatEnabled === true && normalizePlans(academy).shift.enabled === true && school?.chatEnabled !== false;
export const directMessageUsable = (academy = {}, school = null) => academy?.alterDmEnabled === true && chatUsable(academy, school);
/** 1:1 메시지 스위치 둘. 읽기는 상대가 쓴 글을 AI 제공자에게 보내는 일이라 보내기와 따로 켠다(2026-12-31). */
export const directMessageFlags = (academy = {}, school = null) => ({
  alterDmEnabled: directMessageUsable(academy, school),
  alterDmReadEnabled: academy?.alterDmReadEnabled === true && chatUsable(academy, school),
});

/**
 * 보드를 만들고 고치는 Alter 도구는 보드 화면 API와 같은 스위치를 따른다(#865).
 * 보드 라우트(middleware/board.js isBoardEnabled)는 학원 보드 기능, Shift 요금제, 보드 학교의 보드 기능을 본다.
 * Alter는 컨트롤러를 직접 불러 그 미들웨어를 거치지 않으므로, 보드 기능을 끈 학원·학교에서도 보드를 만들고 고칠 수 있었다.
 * Alter가 다루는 보드는 지금 학교의 보드뿐이라(lib/boardTargets.js loadManageableBoards) 지금 학교의 스위치를 본다.
 * 학원 문서의 boardEnabled는 기본이 켜짐이라 값이 없으면 켜진 것으로 본다. 학교를 모르면 학교 스위치는 막지 않는다.
 */
export const boardUsable = (academy = {}, school = null) =>
  academy?.boardEnabled !== false && normalizePlans(academy).shift.enabled === true && school?.boardEnabled !== false;

export { driveUsable };
export const flagsFromAcademy = (academy = {}, school = null) => ({
  webSearchEnabled: academy?.webSearchEnabled === true,
  imageGenEnabled: academy?.imageGenEnabled === true,
  alterEventTriggersEnabled: academy?.alterEventTriggersEnabled === true,
  alterStudentModeEnabled: academy?.alterStudentModeEnabled === true,
  ...directMessageFlags(academy, school),
  boardUsable: boardUsable(academy, school),
  alterGoogleCalendarEnabled: academy?.alterGoogleCalendarEnabled === true,
  alterExternalMcpEnabled: academy?.alterExternalMcpEnabled === true,
  alterGoogleDriveEnabled: academy?.alterGoogleDriveEnabled === true,
  driveEnabled: driveUsable(academy),
});

/**
 * 학원 플래그에 학기 상태를 더한다. 활성화되지 않은 학기(isActivated가 false: 지난 학기, 아직 열지 않은 학기)는
 * 읽기만 한다(사용자 결정 2026-12-09).
 * 학기를 모르면 막지 않는다.
 */
export const flagsForTurn = (academy = {}, season = null, school = null) => ({
  ...flagsFromAcademy(academy, school),
  seasonActive: season?.isActivated !== false,
});

export const buildSkillGate = (ctx = {}, skill = null) => ({
  actor: actorFromAlterCtx(ctx),
  flags: { ...flagsForTurn(ctx.academy, ctx.season, ctx.school), schoolPlace: Boolean(ctx.place) },
  chip: skill
    ? {
        id: skill.id,
        title: skill.name || skill.meta?.title || skill.id,
        allowedTools: skill.meta?.allowedTools || skill.tools || [],
      }
    : null,
});

/** 「플랜」의 「Alter 기능」이 아닌 곳에서 켜는 스위치. 어디서 켜는지 바로 말한다. */
const FLAG_MESSAGE = {
  boardUsable:
    "이 학교에서는 보드 기능을 쓸 수 없어(학원·학교의 보드 기능이 꺼져 있거나 요금제에 없음) 보드를 만들거나 고치지 않았습니다. 학원 소유자나 학교 관리자가 설정에서 보드 기능을 켤 수 있습니다.",
  alterExternalMcpEnabled: "이 학원은 외부 MCP 서버가 꺼져 있습니다. 학원 소유자가 아카데미의 「AI」에서 켤 수 있습니다.",
};

const flagMessage = (meta, actor) => {
  const own = meta.requiredFlags.map((flag) => FLAG_MESSAGE[flag]).find(Boolean);
  if (own) return own;
  const label = flagLabel(meta.requiredFlags);
  return `이 학원은 ${label}${particle(label, "이/가")} 꺼져 있습니다. 아카데미 관리자가 「플랜」에서 켤 수 있습니다.`;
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
  const openTo = flags?.schoolPlace ? withoutSeason(meta.id) : "";
  if (flags?.schoolPlace) {
    // 학기 없이 학교에서 여는 턴. 표(core/withoutSeason.js)에 적은 일만 연다.
    if (!openTo) return deny("SEASON_REQUIRED", seasonMessage(meta), "none");
    if (actor?.role === "member" && openTo !== "member") return deny("ROLE_DENIED", staffMessage(meta), "none");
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
  const memberOpen = actor?.role === "member" && openTo === "member";
  if (meta.requiredRoles.length && !memberOpen && !meta.requiredRoles.includes(actor?.role)) {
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

const noteToolDecision = async (tool, skillGate, serverCtx, decision) => {
  if (decision.decision !== "allow" && decision.decision !== "deny") return;
  await recordSkillAudit({
    academyId: serverCtx?.academyId,
    userId: String(serverCtx?.user?._id || ""),
    role: skillGate?.actor?.role || "",
    skillId: tool?.meta?.id || tool?.name || "",
    kind: tool?.meta?.kind || "",
    decision: decision.decision === "deny" ? "deny" : "execute",
    reasonCode: decision.reasonCode,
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
      await noteToolDecision(tool, skillGate, serverCtx, decision);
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
