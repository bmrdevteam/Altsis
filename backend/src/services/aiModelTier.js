/**
 * 초안 스킬의 모델 등급(#2179). 기본은 학원이 고른 모델이고, 결과물 품질이 답을 좌우하는 긴 초안 스킬만
 * 상위 모델로 올린다. 학원에 저장된 AI 설정은 바꾸지 않는다. 바꾸는 것은 그 실행기 한 번의 「모델 호출 칸」
 * (aiProvider·aiModel·aiApiKey)뿐이다.
 *
 * 2026-12-19 사용자: 상위 모델은 "gpt-6-luna". 학원당 상위 모델 호출 한도는 아직 정하지 않아, 운영에서는 꺼 두고
 * 측정 회차(tier=upper)와 서버 스위치(ALTER_UPPER_TIER=on)로만 켠다. 한도를 정하면 여기서 센다.
 *
 * 들이는 기준: 모델 관문(alter/eval/models/gate.js)을 통과한 모델만(eval/models/admittedModels.json, 시험이 본다).
 * 학생 정보를 읽는 스킬(registerDraftSkill studentData)은 올리지 않는다. 학원이 고른 공급자 밖으로 학생 정보가
 * 나가지 않게 하려는 것이다(registry.js가 둘을 함께 못 두게 막는다).
 */
import { Academy } from "../models/Academy.js";
import { getPlatformSettings } from "./platformSettings.js";
import { aiRunOverride, credentialsForRunModel } from "./aiRunOverride.js";

export const MODEL_TIERS = Object.freeze(["base", "upper"]);

/** 상위 모델. 바꿀 때는 관문 기록(admittedModels.json)을 먼저 남긴다. */
export const UPPER_MODEL = "gpt-6-luna";

/** 상위 모델로 올리는 것이 켜져 있는가: 측정 회차가 tier=upper로 정했거나, 서버 스위치가 켜졌을 때. */
export const upperTierOn = (env = process.env) =>
  aiRunOverride()?.tier === "upper" || String(env?.ALTER_UPPER_TIER || "").trim().toLowerCase() === "on";

const base = (academy, reason) => ({ academy, tier: "base", ...(reason ? { reason } : {}) });

/**
 * 이 실행기 한 번에 쓸 학원 AI 정보.
 * @param {"base"|"upper"} tier 스킬이 선언한 등급
 * @param {object} academy loadAcademyForAi가 돌려준 학원(이미 키·모델이 정해진 것)
 * @param {string} academyId
 * @param {{ findAcademy?: Function, platform?: Function, env?: object }} [deps] 시험용
 * @returns {Promise<{ academy: object, tier: "base"|"upper", reason?: string }>}
 *   reason: 상위로 올리지 못한 까닭(OFF는 적지 않음). RUN_MODEL_FIXED: 측정이 모델을 정함, NO_UPPER_KEY: 그 공급자 키 없음.
 */
export const academyForTier = async (tier, academy, academyId, deps = {}) => {
  if (tier !== "upper" || !academy || !upperTierOn(deps.env)) return base(academy);
  // 측정 회차가 모델을 정했으면 그 모델로 잰다(모델 비교 회차에 승급이 섞이지 않게).
  if (aiRunOverride()?.model) return base(academy, "RUN_MODEL_FIXED");
  if (academy.aiModel === UPPER_MODEL) return { academy, tier: "upper" };
  const raw = deps.findAcademy
    ? await deps.findAcademy(academyId)
    : await Academy.findOne({ academyId }, "+aiApiKey").lean();
  const platform = deps.platform ? await deps.platform() : await getPlatformSettings();
  const creds = credentialsForRunModel(raw, platform, UPPER_MODEL);
  if (!creds) return base(academy, "NO_UPPER_KEY");
  return {
    academy: { ...academy, aiKeySource: creds.source, aiApiKey: creds.apiKey, aiProvider: creds.provider, aiModel: creds.model },
    tier: "upper",
  };
};

/** 모델 쪽 실패인가: 공급자 HTTP 오류(aiProvider throwHttpError가 apiMessage를 붙임), AI_ 코드, 5xx·상태 없음. */
export const modelFault = (err) =>
  Boolean(err) &&
  (Object.prototype.hasOwnProperty.call(err, "apiMessage") ||
    String(err.code || "").startsWith("AI_") ||
    !err.status ||
    err.status >= 500);

/**
 * 등급을 선언한 실행기를 감싼다. 상위 모델 호출이 실패하면(키 만료·한도·공급자 오류) 같은 요청을 학원 모델로
 * 한 번 다시 돌린다. 사람이 받는 결과가 승급 때문에 오류로 끝나지 않게.
 * 결과에 modelTier(실제로 쓴 등급)와 modelTierReason을 붙인다.
 */
export const withModelTier = (tier, execute, deps = {}) => {
  if (tier !== "upper") return execute;
  return async (args = {}) => {
    const picked = await academyForTier(tier, args.academy, args.academyId, deps);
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
