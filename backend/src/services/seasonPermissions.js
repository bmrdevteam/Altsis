/**
 * 학기 권한(수업 개설·수강신청·평가)을 켜고 끈다. 학기 설정 화면(컨트롤러)과 Alter 설정 도구가 함께 쓴다.
 * 역할(교사·학생) 기본값을 바꾸면 예외로 따로 지정한 등록은 그대로 두고 나머지 등록에 같은 값을 쓴다.
 */

import { Registration } from "../models/index.js";

export const SEASON_PERMISSION_FIELDS = {
  syllabus: "permissionSyllabusV2",
  enrollment: "permissionEnrollmentV2",
  evaluation: "permissionEvaluationV2",
};

export const SEASON_PERMISSION_LABELS = {
  syllabus: "수업 개설",
  enrollment: "수강신청",
  evaluation: "평가",
};

/** @returns {string|undefined} */
export const getSeasonPermissionField = (type) => SEASON_PERMISSION_FIELDS[type];

/**
 * @param {string} academyId
 * @param {object} season Mongoose 문서
 * @param {string} field permission...V2
 * @param {{ teacher?: boolean, student?: boolean }} values
 */
export const applySeasonPermission = async (academyId, season, field, values = {}) => {
  for (const role of ["teacher", "student"]) {
    if (typeof values[role] !== "boolean") continue;
    season[field].teacher = role === "teacher" ? values[role] : season[field].teacher;
    season[field].student = role === "student" ? values[role] : season[field].student;
    season.markModified(field);
    await season.save();
    await Registration(academyId).updateMany(
      {
        season: season._id,
        role,
        _id: { $nin: (season[field].exceptions || []).map((ex) => ex.registration) },
      },
      { [field]: values[role] }
    );
  }
  return season;
};
