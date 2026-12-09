/**
 * Alter 턴의 스킬 판정. 화면 칩과 사용자 정의 스킬은 에이전트 경로로 돈다.
 * HTTP 처리 없이 값만 정해 단위 테스트로 본다.
 */
import { chipSkillId } from "../alter/skills/registry.js";
import { SKILL_IDS, detectSkillFromMessage } from "../services/aiSkills.js";

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

/**
 * @returns {{ skill: string, chipSkill: string, customSkillId: string, runAs: string }}
 * skill은 저장·거절 판정에 쓰는 이름, runAs는 실제로 실행할 스킬이다.
 */
export const resolveTurnSkill = ({ rawSkill, message = "", autoDetectSkill = true, rawCustomSkillId } = {}) => {
  let skill = rawSkill;
  if (!skill && autoDetectSkill) skill = detectSkillFromMessage(message);
  skill = skill || SKILL_IDS.CHAT;
  // 사용자 정의 스킬은 24자리 문자열 id 하나만 받는다. 고른 턴은 에이전트 턴으로 저장하고 초안 칩 거절도 보지 않는다.
  const customSkillId =
    typeof rawCustomSkillId === "string" && OBJECT_ID_RE.test(rawCustomSkillId) ? rawCustomSkillId : "";
  if (customSkillId) skill = SKILL_IDS.AGENT;
  // 화면 칩으로 고른 학교 업무 스킬은 에이전트 경로로 돌리고, 그 스킬의 도구와 절차만 쓴다.
  const chipSkill = customSkillId ? "" : chipSkillId(skill);
  const runAs = chipSkill || customSkillId ? SKILL_IDS.AGENT : skill;
  return { skill, chipSkill, customSkillId, runAs };
};
