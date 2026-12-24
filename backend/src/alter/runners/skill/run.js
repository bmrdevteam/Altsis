/**
 * Skill runner. Selects one skill and calls runAlterAgent with only its tools.
 * The skill's own step limit applies (at most MAX_SKILL_TOOL_STEPS). A tighter cap from the caller wins.
 */

import { AlterError } from "../../core/errors.js";
import { MAX_AGENT_TOOL_STEPS } from "../../core/limits.js";
import { buildSkillGate } from "../../policy/skillGate.js";
import { guardAlterAgent, prepareAlterAgentCall } from "../../../services/alterAgent.js";
import { runAlterAgent } from "../../agent/runAlterAgent.js";
import { getCapability } from "../../skills/catalog.js";
import { resolveSkillForTurn, toolsForSkill } from "../../skills/registry.js";
import { turnLanguageLine } from "../../agent/turnLanguage.js";

/** 스킬 절차는 한국어로 적혀 있다. 답은 사용자가 질문한 언어로 쓰게 한다. */
export const SKILL_ANSWER_LANGUAGE =
  "답은 사용자가 질문한 언어로 쓴다. 영어로 물으면 절차·도구 결과가 한국어여도 영어로 답한다.";

const depsFor = (mode, ctx = {}) => {
  if (mode === "event") return { mode, includeScheduleTool: false, includeTriggerTool: true };
  if (mode === "schedule") return { mode, includeScheduleTool: false, includeTriggerTool: false };
  return {
    mode: "chat",
    includeScheduleTool:
      ctx.allowScheduleTool !== false &&
      (!ctx.academy || ctx.academy.alterSchedulesEnabled === true),
    includeTriggerTool: Array.isArray(ctx.triggerEvents),
  };
};

/**
 * 스킬 권한에 쓰는 역할. 채팅 입구(chatRole)와 같이 학교 관리자와 소유자는 교사로 본다.
 */
export const skillRoleOf = (ctx = {}) => {
  const registrationRole = String(ctx.registration?.role || "");
  if (ctx.isSchoolManager === true || ctx.user?.auth === "owner") return "teacher";
  return registrationRole;
};

/** Shared by the live chat runner and the skill runner. */
export const prepareGatedTurn = (args = {}) => {
  const prepared = prepareAlterAgentCall(args);
  const role = skillRoleOf(prepared.ctx);
  // 사용자 정의 스킬은 러너가 미리 읽어 넘긴다. 채팅에서만 쓴다.
  if (args.customSkill && prepared.mode && prepared.mode !== "chat") {
    throw new AlterError("FORBIDDEN", 403, "사용자 정의 스킬은 대화에서만 쓸 수 있습니다.");
  }
  const skill =
    args.customSkill ||
    resolveSkillForTurn({
      message: prepared.input.message,
      role,
      skillId: args.skillId,
    });
  const skillGate = buildSkillGate(prepared.ctx, skill);
  const requestedChip = String(args.chipId || "").trim();
  if (requestedChip && requestedChip !== "chat" && requestedChip !== "agent") {
    const meta = getCapability(requestedChip);
    skillGate.chip = {
      id: meta?.id || requestedChip,
      title: meta?.title || requestedChip,
      allowedTools: meta?.allowedTools || [],
    };
  }
  if (skill && !skill.permission.roles.includes(role)) {
    throw new AlterError("FORBIDDEN", 403, "권한이 없습니다.");
  }
  const base = {
    ...prepared,
    limits: { ...(prepared.limits || {}), ...(args.limits || {}) },
  };
  if (!skill) return { prepared: base, skillGate, skill: null };
  const prior = String(prepared.input.guidelines || "").trim();
  const skillTools = toolsForSkill(skill, depsFor(prepared.mode, prepared.ctx));
  // 스킬 한도는 사람이 보는 채팅에서만 올린다. 예약·이벤트는 기본 한도, 쓸 도구가 없으면 0이다.
  const raised = prepared.mode === "chat" || !prepared.mode ? skill.maxToolSteps : MAX_AGENT_TOOL_STEPS;
  const caller = Number(base.limits.maxToolSteps);
  const skillSteps = skillTools.length
    ? Math.min(raised, Number.isFinite(caller) ? caller : raised)
    : 0;
  return {
    skill,
    skillGate,
    prepared: {
      ...base,
      tools: skillTools,
      limits: { ...base.limits, maxToolSteps: skillSteps },
      input: skill.custom
        ? { ...prepared.input, procedure: skill.procedure }
        : {
            ...prepared.input,
            // 절차문·학교 지침이 한국어라 영어 요청에도 한국어로 답했다(100건 재테스트 R06·M05).
            // 답의 언어 줄은 학교 지침 뒤 맨 끝에 둔다. 언어는 턴 안내와 같은 함수가 정한다(agent/turnLanguage.js).
            guidelines: [skill.prompt, prior, SKILL_ANSWER_LANGUAGE, turnLanguageLine(prepared)]
              .filter(Boolean)
              .join("\n\n"),
          },
    },
  };
};

export const runSkillAgent = (args = {}) =>
  guardAlterAgent(() => {
    const turned = prepareGatedTurn(args);
    if (!turned.skill) throw new AlterError("NOT_FOUND", 404, "스킬을 찾을 수 없습니다.");
    return runAlterAgent({ ...turned.prepared, skillGate: turned.skillGate });
  });
