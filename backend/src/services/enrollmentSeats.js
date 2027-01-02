/**
 * 수업의 수강 인원(syllabus.count)을 바꾸는 곳. 신청과 취소가 겹쳐도 어긋나지 않게 읽은 값을 다시 쓰지 않고
 * DB에서 바로 더하고 뺀다. 정원 확인과 더하기도 한 번에 해서, 여럿이 함께 신청해도 정원을 넘지 않는다.
 */
import { Enrollment, Syllabus } from "../models/index.js";

/** 정원이 없거나(0) 자리가 남은 수업 */
const HAS_SEAT = { $or: [{ limit: { $in: [0, null] } }, { $expr: { $lt: ["$count", "$limit"] } }] };

/**
 * 자리 하나를 잡는다.
 * @param {string} academyId
 * @param {unknown} syllabusId
 * @returns {Promise<boolean>} 자리가 없으면 false
 */
export const reserveSeat = async (academyId, syllabusId) => {
  const result = await Syllabus(academyId).updateOne({ _id: syllabusId, ...HAS_SEAT }, { $inc: { count: 1 } });
  return result.modifiedCount === 1;
};

/** 잡은 자리 하나를 돌려준다. */
export const releaseSeat = async (academyId, syllabusId) => {
  await Syllabus(academyId).updateOne({ _id: syllabusId }, { $inc: { count: -1 } });
};

/**
 * 잡아 둔 자리에 수강을 저장한다. 저장하지 못하면 자리를 돌려주고 오류를 그대로 던진다.
 * @param {string} academyId
 * @param {object} enrollment 새 수강(Mongoose 문서)
 */
export const saveEnrollmentInSeat = async (academyId, enrollment) => {
  try {
    await enrollment.save();
  } catch (err) {
    await releaseSeat(academyId, enrollment.syllabus);
    throw err;
  }
};

/**
 * 수강을 지우고 자리를 돌려준다. 같은 취소가 겹치면 실제로 지운 요청만 인원을 줄인다.
 * @param {string} academyId
 * @param {{ _id: unknown, syllabus: unknown }} enrollment
 * @returns {Promise<boolean>} 다른 요청이 이미 지웠으면 false
 */
export const deleteEnrollmentAndRelease = async (academyId, enrollment) => {
  const { deletedCount } = await Enrollment(academyId).deleteOne({ _id: enrollment._id });
  if (deletedCount !== 1) return false;
  await releaseSeat(academyId, enrollment.syllabus);
  return true;
};
