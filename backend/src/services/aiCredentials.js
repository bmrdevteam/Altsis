/**
 * 아카데미 AI 키 결정
 * @namespace Services.AiCredentialsService
 *
 * 아카데미는 소유자가 제공하는 기본 키(platform)나 자체 키(academy) 중 하나를 쓴다.
 * - platform: 소유자 키·모델로 호출하고, CTRL 월 토큰 한도로 사용량을 관리한다.
 * - academy: 아카데미 키·모델로 호출하고, CTRL 월 토큰 한도는 적용하지 않는다.
 *
 * AI 기능 코드는 loadAcademyForAi()가 돌려준 객체의
 * aiApiKey / aiProvider / aiModel을 그대로 쓰면 된다.
 */
import { Academy } from "../models/Academy.js";
import { getPlatformSettings } from "./platformSettings.js";
import { persistCtrlUsageMonth } from "./entitlement.js";
import { imageCredentials } from "./aiImageSetting.js";
import { isTestOnlyProvider } from "./aiProvider.js";
import { AiRunOverrideError, aiRunOverride, credentialsForRunModel } from "./aiRunOverride.js";

export const AI_KEY_SOURCES = ["platform", "academy"];

/**
 * @param {unknown} source
 * @returns {source is "platform"|"academy"}
 */
export const isValidAiKeySource = (source) =>
  typeof source === "string" && AI_KEY_SOURCES.includes(source);

/**
 * 저장된 선택이 있으면 따르고, 없으면(기존 아카데미) 자체 키 유무로 정한다.
 * academy 문서는 +aiApiKey로 읽은 것이어야 한다.
 * @param {{ aiKeySource?: string, aiApiKey?: string }|null|undefined} academy
 * @returns {"platform"|"academy"}
 */
export const resolveAiKeySource = (academy) => {
  if (isValidAiKeySource(academy?.aiKeySource)) return academy.aiKeySource;
  return academy?.aiApiKey ? "academy" : "platform";
};

/**
 * @param {{ aiKeySource?: string, aiApiKey?: string, aiProvider?: string, aiModel?: string }} academy
 * @param {{ aiApiKey?: string, aiProvider?: string, aiModel?: string }|null} platform
 * @returns {{ source: "platform"|"academy", apiKey: string|null, provider: string|undefined, model: string|undefined }}
 */
export const resolveAcademyAiCredentials = (academy, platform) => {
  const source = resolveAiKeySource(academy);
  if (source === "academy") {
    return {
      source,
      apiKey: academy?.aiApiKey || null,
      provider: academy?.aiProvider,
      model: academy?.aiModel,
    };
  }
  return {
    source,
    apiKey: platform?.aiApiKey || null,
    provider: platform?.aiProvider,
    // 소유자가 모델을 비워 두면 제공자 기본 모델을 쓴다(resolveModel).
    model: platform?.aiModel || undefined,
  };
};

/**
 * 학생에게 AI를 닫는 학원인지: 지금 쓰는 제공자(자체 키 또는 소유자 기본)가 테스트용이면 닫는다. 학교의 스위치와 예외 목록보다 먼저다.
 * academy 문서는 +aiApiKey로 읽은 것이어야 한다.
 */
export const isStudentAiClosed = (academy, platform) =>
  isTestOnlyProvider(resolveAcademyAiCredentials(academy, platform).provider);

/**
 * AI 호출용 아카데미 정보. 저장하면 안 되는 평범한 객체를 돌려준다
 * (소유자 키가 아카데미 문서에 섞여 저장되지 않도록).
 * @param {string} academyId
 * @returns {Promise<object|null>}
 */
export const loadAcademyForAi = async (academyId) => {
  const doc = await Academy.findOne({ academyId }, "+aiApiKey +aiImageApiKey");
  if (!doc) return null;

  // 달이 바뀌었으면 CTRL 사용량을 0으로 저장해 둔다(문서 저장은 여기서만).
  await persistCtrlUsageMonth(doc);

  const academy = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
  const platform = await getPlatformSettings();
  // 서버 측정이 모델을 정한 턴만(services/aiRunOverride.js). 그 밖에는 저장된 설정 그대로.
  const runModel = aiRunOverride()?.model;
  const creds = runModel ? credentialsForRunModel(academy, platform, runModel) : resolveAcademyAiCredentials(academy, platform);
  if (!creds) throw new AiRunOverrideError("EVAL_MODEL_UNAVAILABLE");

  const { aiImageProvider: _provider, aiImageApiKey: _key, ...rest } = academy;
  return {
    ...rest,
    aiKeySource: creds.source,
    aiApiKey: creds.apiKey || undefined,
    aiProvider: creds.provider,
    aiModel: creds.model,
    studentAiClosed: isStudentAiClosed(academy, platform),
    // 그림은 글과 다른 제공자·키를 쓸 수 있다(services/aiImageSetting.js).
    aiImage: imageCredentials(resolveAiKeySource(academy) === "academy" ? academy : platform),
  };
};

/**
 * 사용 로그 기록 시 키 출처만 가볍게 확인한다.
 * @param {string} academyId
 * @returns {Promise<"platform"|"academy">}
 */
export const getAcademyAiKeySource = async (academyId) => {
  const academy = await Academy.findOne({ academyId })
    .select("aiKeySource +aiApiKey")
    .lean();
  return resolveAiKeySource(academy);
};
