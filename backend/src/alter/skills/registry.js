/**
 * Skill registry. Choosing a skill does not call the agent.
 * The runner asks runAlterAgent with this registry's tool list.
 */

import { createAgentTools, listTools } from "../tools/registry.js";
import fixtureBrief from "./defs/fixtureBrief.skill.js";
import schoolSearch from "./defs/schoolSearch.skill.js";
import creditRules from "./defs/creditRules.skill.js";
import screenSummary from "./defs/screenSummary.skill.js";
import classReview from "./defs/classReview.skill.js";
import studentSupport from "./defs/studentSupport.skill.js";
import adminBrief from "./defs/adminBrief.skill.js";

const SKILLS = [fixtureBrief, schoolSearch, creditRules, screenSummary, classReview, studentSupport, adminBrief];

const knownTools = new Set(listTools().map((tool) => tool.name));
for (const skill of SKILLS) {
  for (const name of skill.tools) {
    if (!knownTools.has(name)) {
      throw new Error(`${skill.id} 의 도구가 레지스트리에 없습니다: ${name}`);
    }
  }
}

const byId = new Map(SKILLS.map((skill) => [skill.id, skill]));

export const listSkills = () => SKILLS.slice();

export const getSkill = (id) => byId.get(String(id || "")) || null;

/** 화면 칩으로 고른 스킬 id면 그대로, 아니면 "". */
export const chipSkillId = (id) => (getSkill(id)?.chip ? String(id) : "");

/** Catalog a chooser can read. Execution stays in the skill runner. */
export const describeSkills = (role) =>
  listSkills()
    .filter((skill) => !role || skill.permission.roles.includes(role))
    .map((skill) => ({
      id: skill.id,
      name: skill.name,
      description: skill.description,
      when: skill.when,
      tools: skill.tools.slice(),
      readOnly: skill.readOnly,
    }));

/**
 * Pick a skill when the message names its id and the role is allowed.
 * Ordinary chat does not name these ids, so it keeps the full chat tool set.
 */
export const selectSkill = ({ message, role } = {}) => {
  const text = String(message || "");
  const roleName = String(role || "");
  return (
    listSkills().find((skill) => {
      if (roleName && !skill.permission.roles.includes(roleName)) return false;
      return text.includes(skill.id);
    }) || null
  );
};

/**
 * The skill for this turn. An explicit id wins.
 * A named id the role cannot use is still returned so the runner can refuse it.
 */
export const resolveSkillForTurn = ({ message, role, skillId } = {}) => {
  if (skillId) return getSkill(skillId);
  const selected = selectSkill({ message, role });
  if (selected) return selected;
  const text = String(message || "");
  return listSkills().find((skill) => text.includes(skill.id)) || null;
};

/** Runtime tools for one skill. Names outside the skill are omitted. */
export const toolsForSkill = (skill, deps = {}) => {
  const allowed = new Set(skill?.tools || []);
  return createAgentTools(deps).filter((tool) => allowed.has(tool.name));
};

/**
 * 에이전트에 넣는 학교 업무 절차. 칩(수업 점검·학생 지원·행정 정리)을 에이전트로 합치면서(2026-12-10)
 * 칩을 고르지 않아도 질문이 그 업무면 같은 순서를 따르게 한다. 도구는 에이전트 전체 목록을 그대로 쓴다.
 */
export const workProcedureNote = () => {
  const blocks = SKILLS.filter((skill) => skill.chip).map((skill) => {
    const steps = String(skill.prompt || "")
      .split("\n")
      .filter((line) => line.trim() && !/^이 스킬은 .*절차를 따른다/.test(line.trim()));
    return [`[${skill.name}] ${skill.when}`, ...steps].join("\n");
  });
  if (!blocks.length) return "";
  return `학교 업무 절차(질문이 아래 업무에 해당하면 그 순서를 따르세요. 해당하지 않으면 무시하세요):\n${blocks.join("\n\n")}`;
};
