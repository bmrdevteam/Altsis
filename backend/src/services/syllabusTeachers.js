/**
 * 수업의 담당 교사가 될 수 있는 사람인지 학기 등록으로 확인한다(DB를 읽는 쪽). 규칙은 utils/syllabusTeachers.js다.
 * 담당 교사 목록을 저장하는 길은 모두 resolveSyllabusTeachers를, 담당 교사로 승인하는 길은 isSeasonTeacher를 지난다.
 */
import { Registration } from "../models/index.js";
import { buildSyllabusTeachers } from "../utils/syllabusTeachers.js";
import { isObjectIdString } from "./enrollmentAccess.js";

const teacherRegistrations = (season) => ({ season, role: "teacher" });

/**
 * 요청의 교사 목록을 저장할 모양으로. 새로 넣는 사람은 그 학기의 교사 등록이 있어야 한다.
 * @param {string} academyId
 * @param {{ season: unknown, current?: object[], requested: unknown }} args
 * @returns {Promise<ReturnType<typeof buildSyllabusTeachers>>}
 */
export const resolveSyllabusTeachers = async (academyId, { season, current = [], requested }) => {
  const ids = (Array.isArray(requested) ? requested : []).map((one) => one?._id).filter(isObjectIdString);
  const registered = ids.length
    ? await Registration(academyId)
        .find({ ...teacherRegistrations(season), user: { $in: ids } })
        .select("user userId userName")
        .lean()
    : [];
  return buildSyllabusTeachers(current, requested, registered);
};

/** 그 학기에 교사로 등록된 사람인지 */
export const isSeasonTeacher = async (academyId, season, userId) =>
  Boolean(await Registration(academyId).exists({ ...teacherRegistrations(season), user: userId }));
