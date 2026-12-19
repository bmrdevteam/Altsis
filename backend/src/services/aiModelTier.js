/**
 * 초안 스킬의 모델 등급(#2179). 기본은 학원이 고른 모델이고, 결과물 품질이 답을 좌우하는 긴 초안 스킬만
 * 그 학원 모델보다 한 단계 위 모델로 올린다. 학원에 저장된 AI 설정은 바꾸지 않는다. 바꾸는 것은 그 실행기 한 번의
 * 모델 이름(aiModel)뿐이고 공급자와 키는 학원 것 그대로다. 그래서 학생 정보도 학원이 고른 공급자 밖으로 나가지 않는다.
 *
 * 2026-12-19 사용자: "학원 모델이 기본이고 이 모델에서 승급을 해야해요. 지금은 기본 모델은 gpt 6 luna이고 승급은 gpt
 * 계열에서 좀 더 좋은 결과물을 만들 수 있는 모델로". 그래서 승급 대상은 학원 모델마다 같은 공급자 안에서 정한다(UPGRADES).
 *
 * 들이는 기준: 모델 관문(alter/eval/models/gate.js)을 통과한 모델만 UPGRADES에 넣는다(eval/models/admittedModels.json,
 * 시험이 본다). 표가 비어 있는 학원 모델은 올리지 않는다. 후보는 측정 회차 tier=upper upper=<모델>로 먼저 잰다.
 *
 * 학원당 승급 호출 한도는 아직 정하지 않아 운영에서는 꺼 둔다. 측정 회차(tier=upper)와 서버 스위치(ALTER_UPPER_TIER=on)로만 켠다.
 */
import { aiRunOverride, providerOfModel } from "./aiRunOverride.js";

export const MODEL_TIERS = Object.freeze(["base", "upper"]);

/**
 * 공급자 → { 학원 모델: 승급 모델 }. 같은 공급자 안에서만 올린다.
 * 2026-12-19: GPT 계열 승급 대상은 관문 측정 전이라 비어 있다(후보는 측정 회차 upper=로 잰 뒤 넣는다).
 */
export const UPGRADES = Object.freeze({
  openai: Object.freeze({}),
  anthropic: Object.freeze({}),
  gemini: Object.freeze({}),
});

/** 상위 모델로 올리는 것이 켜져 있는가: 측정 회차가 tier=upper로 정했거나, 서버 스위치가 켜졌을 때. */
export const upperTierOn = (env = process.env) =>
  aiRunOverride()?.tier === "upper" || String(env?.ALTER_UPPER_TIER || "").trim().toLowerCase() === "on";

/**
 * 이 학원 모델의 승급 모델. 측정 회차가 upper=<모델>로 후보를 정했으면 그것(같은 공급자일 때만). 없으면 빈 글.
 * @param {string} provider 학원 공급자(openai|anthropic|gemini)
 * @param {string} model 학원 모델
 */
export const upgradeFor = (provider, model, table = UPGRADES) => {
  const trial = aiRunOverride()?.upper;
  if (trial) return providerOfModel(trial) === provider && trial !== model ? trial : "";
  return table?.[provider]?.[model] || "";
};

const base = (academy, reason) => ({ academy, tier: "base", ...(reason ? { reason } : {}) });

/**
 * 이 실행기 한 번에 쓸 학원 AI 정보.
 * @param {"base"|"upper"} tier 스킬이 선언한 등급
 * @param {object} academy loadAcademyForAi가 돌려준 학원(키·공급자·모델이 정해진 것)
 * @returns {{ academy: object, tier: "base"|"upper", reason?: string, from?: string }}
 *   reason: 올리지 못한 까닭. NO_UPGRADE: 이 학원 모델의 승급 대상이 없음.
 */
export const academyForTier = (tier, academy, { env, table } = {}) => {
  if (tier !== "upper" || !academy || !upperTierOn(env)) return base(academy);
  const to = upgradeFor(String(academy.aiProvider || ""), String(academy.aiModel || ""), table);
  if (!to) return base(academy, "NO_UPGRADE");
  return { academy: { ...academy, aiModel: to }, tier: "upper", from: academy.aiModel };
};

/** 모델 쪽 실패인가: 공급자 HTTP 오류(aiProvider throwHttpError가 apiMessage를 붙임), AI_ 코드, 5xx·상태 없음. */
export const modelFault = (err) =>
  Boolean(err) &&
  (Object.prototype.hasOwnProperty.call(err, "apiMessage") ||
    String(err.code || "").startsWith("AI_") ||
    !err.status ||
    err.status >= 500);

/**
 * 등급을 선언한 실행기를 감싼다. 승급 모델 호출이 실패하면(그 키에서 못 쓰는 모델·한도·공급자 오류) 같은 요청을
 * 학원 모델로 한 번 다시 돌린다. 사람이 받는 결과가 승급 때문에 오류로 끝나지 않게.
 * 결과에 modelTier(실제로 쓴 등급)와 modelTierReason을 붙인다.
 */
export const withModelTier = (tier, execute, opts = {}) => {
  if (tier !== "upper") return execute;
  return async (args = {}) => {
    const picked = academyForTier(tier, args.academy, opts);
    const tag = (out, used, reason) => ({ ...(out || {}), modelTier: used, ...(reason ? { modelTierReason: reason } : {}) });
    if (picked.tier !== "upper") return tag(await execute(args), "base", picked.reason);
    try {
      return tag(await execute({ ...args, academy: picked.academy }), "upper");
    } catch (err) {
      if (!modelFault(err)) throw err; // 입력·권한 오류는 모델 탓이 아니라 학원 모델로 다시 해도 같다
      return tag(await execute(args), "base", "UPPER_FAILED");
    }
  };
};
