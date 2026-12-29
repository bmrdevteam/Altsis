/**
 * AI를 여는 입구의 접근 확인. 누구에게 열지는 alter/policy의 resolveAlterContext가 정하고,
 * 학생 모드와 학기 없는 학교에서 열 수 있는 일(alter/core/withoutSeason.js)은 여기 한 곳에서 붙인다.
 */
import { loadGuidelinesTemplateContext, resolveAlterContext, withoutSeason } from "./seasonAiAccess.js";
import { resolveSkillId } from "./aiDrafts/kernel/catalog.js";
import { SKILL_IDS } from "./aiDrafts/kernel/ids.js";

/** 학생 모드가 열린 Alter 에이전트 대화만 학생에게 연다. */
export const studentModeTurn = ({ skill, customSkillId } = {}) =>
  resolveSkillId(skill) === SKILL_IDS.AGENT && !customSkillId;

/** 한 턴의 스킬로 접근 확인의 선택지를 정한다. 사용자 정의 스킬은 학기로 학교를 정하므로 학기가 필요하다. */
export const entryOf = ({ skill, customSkillId } = {}) => ({
  allowStudent: studentModeTurn({ skill, customSkillId }),
  allowSchool: (!customSkillId && withoutSeason(resolveSkillId(skill))) || false,
});

/**
 * @param {string} seasonId 학기 id. 학기에 등록되지 않은 사람은 학교를 가리키는 글자(alter/core/place.js)를 보낸다.
 * @param {{ allowStudent?: boolean, allowSchool?: false|"staff"|"member" }} [entry]
 */
export const assertSeasonAiAccess = async (academyId, user, seasonId, { allowStudent = false, allowSchool = false } = {}) => {
  const ctx = await resolveAlterContext(academyId, user, seasonId, { runner: "chat", allowStudent, allowSchool });
  return {
    academy: ctx.academy,
    season: ctx.season,
    school: ctx.school,
    registration: ctx.registration,
  };
};

export const assertGuidelinesTemplateAccess = (academyId, user, seasonId) =>
  loadGuidelinesTemplateContext(academyId, user, seasonId);
