/**
 * 초안 스킬 레지스트리(#874).
 * 스킬 id마다 실행기 하나를 등록하고, runAlterSkill과 칩·확인 실행(executeDispatchSkill)이
 * 스킬별 분기 없이 여기서 찾아 부른다.
 *
 * 실행기는 { academyId, user, academy, season, school, registration, context, message, onEvent }를 받고
 * { text, draft?, review?, tokenUsage } 를 돌려준다.
 *
 * modelTier(#2179): 품질이 결과를 좌우하는 긴 초안은 "upper"로 선언한다. 그 스킬이 불리면 상위 모델로 돈다
 * (services/aiModelTier.js, 학원 설정은 그대로). studentData: 학생 정보를 읽는 스킬. 이런 스킬은 학원이 고른 공급자
 * 밖으로 나가지 않게 upper로 선언하지 못한다. 레지스트리는 선언만 들고, 등급대로 부르는 것은 부르는 쪽
 * (aiSkills.js withModelTier)이다(레지스트리는 다른 모듈을 부르지 않는다, #874).
 */

/** services/aiModelTier.js MODEL_TIERS와 같다(시험이 본다). */
export const DRAFT_MODEL_TIERS = Object.freeze(["base", "upper"]);

const entries = new Map();

/**
 * @param {string} id 스킬 id(SKILL_IDS 값)
 * @param {{ execute: Function, result?: "draft" | "review", modelTier?: "base" | "upper", studentData?: boolean }} entry
 *   result: 대화 응답에 실행기의 draft를 실을지 review를 실을지. 기본 draft.
 */
export const registerDraftSkill = (id, { execute, result = "draft", modelTier = "base", studentData = false } = {}) => {
  const key = String(id || "").trim();
  if (!key) throw new Error("초안 스킬 id가 비었습니다.");
  if (typeof execute !== "function") throw new Error(`초안 스킬 ${key}의 실행기가 함수가 아닙니다.`);
  if (result !== "draft" && result !== "review") throw new Error(`초안 스킬 ${key}의 result 값이 잘못되었습니다.`);
  if (!DRAFT_MODEL_TIERS.includes(modelTier)) throw new Error(`초안 스킬 ${key}의 modelTier 값이 잘못되었습니다.`);
  if (modelTier === "upper" && studentData) throw new Error(`초안 스킬 ${key}는 학생 정보를 읽어 상위 모델로 올릴 수 없습니다.`);
  if (entries.has(key)) throw new Error(`초안 스킬 ${key}가 이미 등록되어 있습니다.`);
  entries.set(key, Object.freeze({ id: key, execute, result, modelTier, studentData: studentData === true }));
};

/** @returns {{ id: string, execute: Function, result: "draft" | "review", modelTier: "base" | "upper", studentData: boolean } | null} */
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
