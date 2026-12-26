/**
 * 고를 수 있는 고급 모델(공급자 → 후보, 앞의 것이 정하지 않은 학원의 기본값).
 *
 * 후보를 늘리는 법: 아래에 한 줄을 더한다. 설정 화면과 입력칸은 이 표를 읽으므로 고칠 것이 없다. 시험이 다음을 본다.
 * - 측정 관문을 통과했다(alter/eval/models/admittedModels.json).
 * - Alt 배수가 있고 from의 어느 모델보다 크다(constants/aiAltRates.js). 배수가 없으면 1배로 세어 사용량으로 제한되지 않는다.
 * - 이름이 있다(constants/aiModelNames.js).
 *
 * from: 이 모델로 올릴 수 있는 기본 모델. 같은 공급자 안에서만 올린다(학원의 키와 학생 정보가 다른 공급자로 나가지 않게).
 */
export const UPPER_MODELS = Object.freeze({
  openai: Object.freeze([]),
  anthropic: Object.freeze([Object.freeze({ model: "claude-sonnet-5-6", from: Object.freeze(["claude-haiku-5-5"]) })]),
  gemini: Object.freeze([]),
});

/** 저장된 선택(aiUpperModel)이 이 값이면 고급 모델을 쓰지 않는다. 값이 없으면 첫 후보를 쓴다. */
export const NO_UPPER_MODEL = "none";

/** 이 기본 모델에서 고를 수 있는 고급 모델 이름(id)들 */
export const upperModelsFor = (provider, baseModel, table = UPPER_MODELS) =>
  (table?.[provider] || []).filter((one) => one.from.includes(baseModel)).map((one) => one.model);

/** 고급 모델 후보인가(사용량 화면이 「고급」으로 적는다). */
export const isUpperModel = (provider, model) => (UPPER_MODELS[provider] || []).some((one) => one.model === model);
