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
 * 예외가 가리키는 이 학기 등록의 조건.
 * 예외는 사람(userId)에 붙는다(services/seasons.js _hasPermission과 같은 기준). 함께 저장된 registration id는
 * 학기를 복사하면 앞 학기 등록을 가리킬 수 있어, 그 id로 등록을 고치면 앞 학기가 바뀐다.
 * userId가 없는 옛 예외만 registration id로 찾되 이 학기 안으로 좁힌다.
 *
 * @param {unknown} seasonId
 * @param {{ userId?: string, registration?: unknown }} exception
 */
export const exceptionRegistrationQuery = (seasonId, exception) =>
  exception.userId
    ? { season: seasonId, userId: exception.userId }
    : { season: seasonId, _id: exception.registration };

/**
 * 지울 예외의 자리. 화면은 예외에 저장된 registration id를, Alter는 이 학기 등록의 id를 보낸다.
 * 복사한 학기에서는 둘이 다를 수 있어 이 학기 등록의 userId로도 찾는다.
 * @param {{ userId?: string, registration?: unknown }[]} exceptions
 * @param {string} registrationId 요청이 보낸 id
 * @param {{ userId?: string } | null} registration 그 id의 이 학기 등록(없으면 null)
 * @returns {number} 없으면 -1
 */
export const findExceptionIndex = (exceptions, registrationId, registration) =>
  exceptions.findIndex(
    (ex) =>
      String(ex.registration) === registrationId ||
      Boolean(registration?.userId && ex.userId === registration.userId)
  );

/**
 * 역할 기본값을 바꿀 때 고칠 등록의 조건: 이 학기, 그 역할, 예외로 지정되지 않은 사람.
 * @param {unknown} seasonId
 * @param {"teacher"|"student"} role
 * @param {{ userId?: string, registration?: unknown }[]} [exceptions]
 */
export const defaultRegistrationQuery = (seasonId, role, exceptions = []) => ({
  season: seasonId,
  role,
  userId: { $nin: exceptions.filter((ex) => ex.userId).map((ex) => ex.userId) },
  _id: { $nin: exceptions.filter((ex) => !ex.userId && ex.registration).map((ex) => ex.registration) },
});

/**
 * 복사한 학기의 예외를 새 학기 등록에 맞춘다. 새 학기에 등록되지 않은 사람(비활성 계정)의 예외는 뺀다.
 * @param {object} season 새 학기(Mongoose 문서). 저장은 부른 쪽이 한다.
 * @param {{ _id: unknown, userId: string }[]} registrations 새 학기 등록
 */
export const relinkPermissionExceptions = (season, registrations) => {
  const byUserId = new Map(registrations.map((reg) => [reg.userId, reg]));
  for (const field of Object.values(SEASON_PERMISSION_FIELDS)) {
    const exceptions = season[field]?.exceptions;
    if (!exceptions?.length) continue;
    season[field].exceptions = exceptions
      .filter((ex) => byUserId.has(ex.userId))
      .map((ex) => ({
        ...(typeof ex.toObject === "function" ? ex.toObject() : ex),
        registration: String(byUserId.get(ex.userId)._id),
      }));
    season.markModified(field);
  }
};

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
      defaultRegistrationQuery(season._id, role, season[field].exceptions || []),
      { [field]: values[role] }
    );
  }
  return season;
};

/**
 * 예외 하나를 지우고, 그 사람의 이 학기 등록을 역할 기본값으로 되돌린다.
 * @param {string} academyId
 * @param {object} season Mongoose 문서
 * @param {string} field permission...V2
 * @param {string} registrationId 요청이 보낸 등록 id
 * @returns {Promise<boolean>} 예외가 없으면 false
 */
export const removeSeasonPermissionException = async (academyId, season, field, registrationId) => {
  const requested = await Registration(academyId).findOne({ _id: registrationId, season: season._id });
  const { exceptions } = season[field];
  const idx = findExceptionIndex(exceptions, registrationId, requested);
  if (idx === -1) return false;
  const registration = await Registration(academyId).findOne(
    exceptionRegistrationQuery(season._id, exceptions[idx])
  );
  if (registration) {
    registration[field] = season[field][registration.role];
    await registration.save();
  }
  exceptions.splice(idx, 1);
  season.markModified(field);
  await season.save();
  return true;
};
