/**
 * Alter 턴의 스킬 판정. 화면 칩과 사용자 정의 스킬은 에이전트 경로로 돈다.
 * HTTP 처리 없이 값만 정해 단위 테스트로 본다.
 */
import { chipSkillId, getSkill } from "../alter/skills/registry.js";
import { SKILL_CATALOG, SKILL_IDS, detectSkillFromMessage } from "../services/aiSkills.js";
import { filingNeedsJudge } from "../alter/tools/lib/filingAsk.js";
import { lastAssistantText } from "../alter/agent/historyText.js";

/** 예전 이름. 화면이 아직 보낼 수 있다. */
const LEGACY_SKILLS = new Set(["syllabus-review"]);

/** 요청의 skill 값이 Alter가 아는 모드인가. 모르는 값은 chat으로 돌리지 않고 400으로 거절한다. */
export const isKnownTurnSkill = (raw) => {
  const id = String(raw || "").trim();
  if (!id) return false;
  return Object.prototype.hasOwnProperty.call(SKILL_CATALOG, id) || LEGACY_SKILLS.has(id) || !!getSkill(id);
};

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

/**
 * @returns {{ skill: string, chipSkill: string, customSkillId: string, runAs: string }}
 * skill은 저장·거절 판정에 쓰는 이름, runAs는 실제로 실행할 스킬이다.
 */
export const resolveTurnSkill = ({
  rawSkill,
  message = "",
  autoDetectSkill = true,
  explicitDetect = false,
  rawCustomSkillId,
  context = {},
  history = [],
} = {}) => {
  let skill = rawSkill;
  // 기본 챗봇(chat)을 보내면서 자동 감지를 분명히 켠 턴도 감지한다. 화면은 autoDetectSkill=false로 보낸다.
  // explicitDetect는 요청 본문에 autoDetectSkill: true가 실제로 들어 있을 때만 참이다.
  const detect = (!skill && autoDetectSkill) || (skill === SKILL_IDS.CHAT && explicitDetect === true);
  if (detect) skill = detectSkillFromMessage(message, { allowAgent: true });
  skill = skill || SKILL_IDS.CHAT;
  // 사용자 정의 스킬은 24자리 문자열 id 하나만 받는다. 고른 턴은 에이전트 턴으로 저장하고 초안 칩 거절도 보지 않는다.
  const customSkillId =
    typeof rawCustomSkillId === "string" && OBJECT_ID_RE.test(rawCustomSkillId) ? rawCustomSkillId : "";
  if (customSkillId) skill = SKILL_IDS.AGENT;
  // 화면 칩으로 고른 학교 업무 스킬은 에이전트 경로로 돌리고, 그 스킬의 도구와 절차만 쓴다.
  const chipSkill = customSkillId ? "" : chipSkillId(skill);
  // 응답 초안 칩인데 화면에 넣을 재료(첨부·이미 쓴 칸)가 없으면 실행기를 바로 부르지 않고 에이전트가 사용자 말에서
  // 내용을 material로 옮기게 한다. 모든 길이 같은 재료 계약(tools/lib/filingAsk.js)을 지난다.
  const filing = skill === SKILL_IDS.FORM_RESPONSE_DRAFT && filingNeedsJudge({ page: context, priorAnswer: lastAssistantText(history) });
  const runAs = chipSkill || customSkillId || filing ? SKILL_IDS.AGENT : skill;
  return { skill, chipSkill, customSkillId, runAs };
};
