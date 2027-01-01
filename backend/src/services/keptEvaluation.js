/**
 * 수강을 취소해도 써 둔 평가를 잃지 않게 한다(#2552).
 * 취소할 때 따로 보관하고, 같은 학생이 같은 수업을 다시 신청하면 되살린다.
 */
import { KeptEvaluation } from "../models/index.js";
import { logger } from "../log/logger.js";
import { isEmptyValue } from "../utils/isEmptyValue.js";

const keyOf = ({ syllabus, student }) => ({ syllabus, student });

/** 수강 기록을 지우기 전에 부른다. 보관하지 못하면 던져, 평가를 잃은 채 취소되지 않게 한다. */
export const keepEvaluation = async (academyId, enrollment) => {
  if (isEmptyValue(enrollment.evaluation)) return;
  const kept =
    (await KeptEvaluation(academyId).findOne(keyOf(enrollment))) || new (KeptEvaluation(academyId))(keyOf(enrollment));
  kept.season = enrollment.season;
  kept.school = enrollment.school;
  kept.evaluation = enrollment.evaluation;
  kept.markModified("evaluation");
  await kept.save();
};

/** 새 수강 기록의 빈 평가 칸에 보관한 글을 넣는다. 같은 과목의 다른 수강에서 이어받은 글은 그대로 둔다. */
export const restoreEvaluation = async (academyId, enrollment) => {
  const kept = await KeptEvaluation(academyId).findOne(keyOf(enrollment));
  for (const [label, value] of Object.entries(kept?.evaluation || {})) {
    if (isEmptyValue(enrollment.evaluation[label])) enrollment.evaluation[label] = value;
  }
};

/** 되살린 수강 기록이 저장된 뒤 보관한 것을 지운다. 남아도 다음 취소 때 덮어쓰므로 실패해도 신청은 그대로다. */
export const dropKeptEvaluation = async (academyId, enrollment) => {
  try {
    await KeptEvaluation(academyId).deleteOne(keyOf(enrollment));
  } catch (err) {
    logger.warn(`kept evaluation cleanup failed: ${err?.message || err}`);
  }
};

/** 수업·학기·학교를 지울 때 보관한 평가도 지운다. @param {{syllabus?: any, season?: any, school?: any}} where */
export const removeKeptEvaluations = (academyId, where) => KeptEvaluation(academyId).deleteMany(where);
