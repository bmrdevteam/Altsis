/**
 * 입력칸에서 고르는 모델 성능(기본·고성능). 고성능이면 결과물 본문(문서·활동·강의계획서)을 쓰는 걸음만 상위 모델이 쓴다
 * (aiModelTier.js). 읽기·되묻기·짧은 답은 기본 모델 그대로다. 쓴 양은 상위 모델 배수의 Alt로 사용 한도에 쌓인다.
 * 학생은 고를 수 없다(교사·관리자의 업무 문서가 대상이고, 배수가 커서 학생 한도를 한 번에 쓴다).
 */
import { loadAcademyForAi } from "./aiCredentials.js";
import { upperChoiceFor, withPickedQuality } from "./aiModelTier.js";
import { altLimitRoleOf } from "./aiUsageLimits.js";

const canPick = async (academyId, user, roleOf) => (await roleOf(academyId, user)) !== "student";

/** 이 사용자가 고를 수 있는 고성능 모델 { model, rate }. 없으면 null. */
export const upperChoice = async ({ academyId, user }, { load = loadAcademyForAi, roleOf = altLimitRoleOf } = {}) => {
  const choice = upperChoiceFor(await load(academyId));
  return choice && (await canPick(academyId, user, roleOf)) ? choice : null;
};

/** 화면이 보낸 성능으로 한 턴을 돌린다. 고를 수 없는 사람이 보낸 값은 기본으로 돈다. */
export const runWithQuality = async ({ academyId, user, quality }, run, { roleOf = altLimitRoleOf } = {}) =>
  withPickedQuality(quality === "upper" && (await canPick(academyId, user, roleOf)) ? "upper" : "base", run);
