/**
 * 고급 모델 설정의 조회 값과 저장 값. 학원(자체 키)과 소유자(기본 키) 화면이 같은 규칙을 쓴다.
 * Alt 배수는 이 관리자 화면에만 싣는다.
 */
import { altRateOf } from "../constants/aiAltRates.js";
import { aiModelName } from "../constants/aiModelNames.js";
import { NO_UPPER_MODEL, upperModelsFor } from "../constants/aiUpperModels.js";
import { upgradeFor } from "./aiModelTier.js";

const describe = (model) => ({ model, name: aiModelName(model), rate: altRateOf(model) });

/** @param {{ aiProvider?: string, aiModel?: string, aiUpperModel?: string }} ai */
export const upperSettingView = (ai) => ({
  base: describe(ai.aiModel || ""),
  choices: upperModelsFor(ai.aiProvider, ai.aiModel).map(describe),
  selected: upgradeFor(ai) || NO_UPPER_MODEL,
});

/** 저장할 수 있는 값인가: 「쓰지 않음」이거나 지금 기본 모델에서 고를 수 있는 후보 */
export const isUpperSelection = (ai, selected) =>
  selected === NO_UPPER_MODEL || upperModelsFor(ai.aiProvider, ai.aiModel).includes(selected);
