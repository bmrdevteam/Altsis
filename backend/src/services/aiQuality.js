/**
 * 입력칸에서 고르는 모델(기본 모델·고급 모델). 고급이면 결과물 본문(문서·활동·강의계획서)을 쓰는 걸음만 상위 모델이 쓴다
 * (aiModelTier.js). 읽기·되묻기·짧은 답은 기본 모델 그대로다. 쓴 양은 상위 모델 배수의 Alt로 사용 한도에 쌓인다.
 * 학생은 고를 수 없다(교사·관리자의 업무 문서가 대상이고, 배수가 커서 학생 한도를 한 번에 쓴다).
 */
import { aiModelName } from "../constants/aiModelNames.js";
import { loadAcademyForAi } from "./aiCredentials.js";
import { upgradeFor, withPickedQuality } from "./aiModelTier.js";
import { altLimitRoleOf } from "./aiUsageLimits.js";

const canPick = async (academyId, user, roleOf) => (await roleOf(academyId, user)) !== "student";

/**
 * 이 사용자가 고를 수 있는 고급 모델 { name, baseName }. 없으면 null.
 * Alt 배수는 싣지 않는다: 쓰는 사람에게는 보이지 않고 관리자 화면에만 보인다(2026-12-26 사용자).
 */
export const upperChoice = async ({ academyId, user }, { load = loadAcademyForAi, roleOf = altLimitRoleOf } = {}) => {
  const academy = await load(academyId);
  const model = upgradeFor(academy);
  return model && (await canPick(academyId, user, roleOf)) ? { name: aiModelName(model), baseName: aiModelName(academy.aiModel) } : null;
};

/** 화면이 보낸 선택으로 한 턴을 돌린다. 고를 수 없는 사람이 보낸 값은 기본으로 돈다. */
export const runWithQuality = async ({ academyId, user, quality }, run, { roleOf = altLimitRoleOf } = {}) =>
  withPickedQuality(quality === "upper" && (await canPick(academyId, user, roleOf)) ? "upper" : "base", run);
