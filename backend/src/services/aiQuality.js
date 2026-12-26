/**
 * 입력칸에서 고를 수 있는 고급 모델. 누구나 고를 수 있고, 쓴 양이 모델 배수의 Alt로 사용 한도에 쌓인다(aiModelTier.js).
 */
import { aiModelName } from "../constants/aiModelNames.js";
import { loadAcademyForAi } from "./aiCredentials.js";
import { upgradeFor } from "./aiModelTier.js";

/**
 * 이 학원에서 고를 수 있는 고급 모델 { name, baseName }. 없으면 null.
 * Alt 배수는 싣지 않는다: 쓰는 사람에게는 보이지 않고 관리자 화면에만 보인다(2026-12-26 사용자).
 */
export const upperChoice = async (academyId, { load = loadAcademyForAi } = {}) => {
  const academy = await load(academyId);
  const model = upgradeFor(academy);
  return model ? { name: aiModelName(model), baseName: aiModelName(academy.aiModel) } : null;
};
