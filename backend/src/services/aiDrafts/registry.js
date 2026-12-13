/**
 * 초안 스킬 레지스트리(#874).
 * 스킬 id마다 실행기 하나를 등록하고, runAlterSkill과 칩·확인 실행(executeDispatchSkill)이
 * 스킬별 분기 없이 여기서 찾아 부른다.
 *
 * 실행기는 { academyId, user, academy, season, school, registration, context, message, onEvent }를 받고
 * { text, draft?, review?, tokenUsage } 를 돌려준다.
 */

const entries = new Map();

/**
 * @param {string} id 스킬 id(SKILL_IDS 값)
 * @param {{ execute: Function, result?: "draft" | "review" }} entry
 *   result: 대화 응답에 실행기의 draft를 실을지 review를 실을지. 기본 draft.
 */
export const registerDraftSkill = (id, { execute, result = "draft" } = {}) => {
  const key = String(id || "").trim();
  if (!key) throw new Error("초안 스킬 id가 비었습니다.");
  if (typeof execute !== "function") throw new Error(`초안 스킬 ${key}의 실행기가 함수가 아닙니다.`);
  if (result !== "draft" && result !== "review") throw new Error(`초안 스킬 ${key}의 result 값이 잘못되었습니다.`);
  if (entries.has(key)) throw new Error(`초안 스킬 ${key}가 이미 등록되어 있습니다.`);
  entries.set(key, Object.freeze({ id: key, execute, result }));
};

/** @returns {{ id: string, execute: Function, result: "draft" | "review" } | null} */
export const getDraftSkill = (id) => entries.get(String(id || "")) || null;

export const listDraftSkillIds = () => [...entries.keys()];

/** 시험에서 등록한 예시 스킬을 지울 때만 쓴다. */
export const unregisterDraftSkill = (id) => entries.delete(String(id || ""));

/** 실행기 결과 → runAlterSkill 응답 모양 */
export const toSkillTurnResult = (skill, entry, result) => ({
  skill,
  text: result.text,
  review: entry.result === "review" ? result.review : null,
  draft: entry.result === "review" ? null : result.draft,
  tokenUsage: result.tokenUsage,
});
