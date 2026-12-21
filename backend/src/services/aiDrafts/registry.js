/**
 * 초안 스킬 레지스트리(#874).
 * 스킬 id마다 실행기 하나를 등록하고, runAlterSkill과 칩·확인 실행(executeDispatchSkill)이
 * 스킬별 분기 없이 여기서 찾아 부른다.
 *
 * 실행기는 { academyId, user, academy, season, school, registration, context, message, onEvent }를 받고
 * { text, draft?, review?, tokenUsage } 를 돌려준다.
 *
 * modelTier(#2179): 품질이 결과를 좌우하는 긴 초안은 "upper"로 선언한다. 그 스킬이 불리면 학원 모델보다 한 단계 위
 * 모델(같은 공급자·같은 키)로 돈다(services/aiModelTier.js, 학원 설정은 그대로). 레지스트리는 선언만 들고, 등급대로
 * 부르는 것은 부르는 쪽(aiSkills.js withModelTier)이다(레지스트리는 다른 모듈을 부르지 않는다, #874).
 */

/** services/aiModelTier.js MODEL_TIERS와 같다(시험이 본다). */
export const DRAFT_MODEL_TIERS = Object.freeze(["base", "upper"]);

const entries = new Map();

/**
 * @param {string} id 스킬 id(SKILL_IDS 값)
 * @param {{ execute: Function, result?: "draft" | "review", modelTier?: "base" | "upper" }} entry
 *   result: 대화 응답에 실행기의 draft를 실을지 review를 실을지. 기본 draft.
 */
export const registerDraftSkill = (id, { execute, result = "draft", modelTier = "base" } = {}) => {
  const key = String(id || "").trim();
  if (!key) throw new Error("초안 스킬 id가 비었습니다.");
  if (typeof execute !== "function") throw new Error(`초안 스킬 ${key}의 실행기가 함수가 아닙니다.`);
  if (result !== "draft" && result !== "review") throw new Error(`초안 스킬 ${key}의 result 값이 잘못되었습니다.`);
  if (!DRAFT_MODEL_TIERS.includes(modelTier)) throw new Error(`초안 스킬 ${key}의 modelTier 값이 잘못되었습니다.`);
  if (entries.has(key)) throw new Error(`초안 스킬 ${key}가 이미 등록되어 있습니다.`);
  entries.set(key, Object.freeze({ id: key, execute, result, modelTier }));
};

/** @returns {{ id: string, execute: Function, result: "draft" | "review", modelTier: "base" | "upper" } | null} */
export const getDraftSkill = (id) => entries.get(String(id || "")) || null;

export const listDraftSkillIds = () => [...entries.keys()];

/** 시험에서 등록한 예시 스킬을 지울 때만 쓴다. */
export const unregisterDraftSkill = (id) => entries.delete(String(id || ""));

/** services/aiPromptPolicy.js AI_ERRORS.NEEDS_INPUT과 같다(레지스트리는 다른 모듈을 부르지 않는다, 시험이 본다). */
export const NEEDS_INPUT_CODE = "AI_NEEDS_INPUT";

/**
 * 실행기를 부르고, 모델 전에 본 입력 모자람(NEEDS_INPUT)은 오류 대신 그 말을 답으로 돌려준다.
 * 2026-12-21 측정 sk-rev-thin: 점검할 글이 없는 문서 점검이 턴 오류로 끝나 대화가 「오류」가 됐다. 안내 말은 실행기가
 * 이미 쓰고 있으니(무엇을 열거나 넣으면 되는지) 그 말을 그대로 답으로 낸다. 모델을 부르지 않았으니 tokenUsage는 없다.
 * @param {Function} run 등급을 입힌 실행기(aiSkills.js withModelTier)
 */
export const runDraftSkill = async (run, args) => {
  try {
    return await run(args);
  } catch (err) {
    if (err?.code !== NEEDS_INPUT_CODE) throw err;
    return { text: String(err.message || ""), draft: null, review: null, tokenUsage: null, needsInput: true };
  }
};

/** 실행기 결과 → runAlterSkill 응답 모양 */
export const toSkillTurnResult = (skill, entry, result) => ({
  skill,
  text: result.text,
  review: entry.result === "review" ? result.review : null,
  draft: entry.result === "review" ? null : result.draft,
  tokenUsage: result.tokenUsage,
  ...(result.ask ? { ask: result.ask } : {}), // 쓰기 전에 묻기(응답 초안: alterFormResponseAsk.js)
});
