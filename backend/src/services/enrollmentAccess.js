/**
 * 수강(enrollment) 쓰기·읽기 규칙을 한곳에 둔다.
 *
 * 수강신청은 클라이언트가 보낸 syllabus·registration id를 그대로 믿고, 등록이 그 수업과 같은 학기·학교인지,
 * 그 학기가 열려 있는지 보지 않았다. 그래서 수강신청 권한이 있는 다른 학기의 등록으로 닫힌 학기 수업에 들어갈 수 있었다.
 * 수강 목록 조회도 조건 없이 쿼리를 그대로 넘겨 아카데미 전체 수강 정보가 읽혔다.
 * 두 규칙을 컨트롤러 안에서 단계마다 따로 두지 않고 여기서 정해, 화면·Alter(manage_course 초대) 모두 같은 규칙을 지난다.
 *
 * 이 파일은 DB를 부르지 않는다. 컨트롤러가 필요한 문서를 읽어 넘기고, 여기서는 판정만 한다(시험이 DB 없이 돈다).
 */

import { isSchoolManager } from "../utils/schoolManager.js";
import { isCourseTeacher } from "./duty.js";
import { FIELD_INVALID, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { REGISTRATION_SEASON_MISMATCH, SEASON_NOT_ACTIVATED } from "../messages/enrollment.js";

const OBJECT_ID = /^[0-9a-f]{24}$/i;

const sameId = (a, b) => a != null && b != null && String(a) === String(b);

const deny = (status, message) => ({ ok: false, status, message });

/** 문자열 ObjectId인지. 객체·배열(쿼리 연산자)은 받지 않는다. */
export const isObjectIdString = (value) => typeof value === "string" && OBJECT_ID.test(value);

/**
 * 수강신청 대상 확인: 등록·수업·학기가 같은 학기·학교를 가리키고, 그 학기가 열려 있는지.
 * 권한(본인 신청·멘토 초대)은 컨트롤러가 이어서 본다. 이 검사는 누가 신청하든 먼저 지난다.
 *
 * @param {{ syllabus: object, registration: object, season: object | null | undefined }} args
 * @returns {{ ok: true } | { ok: false, status: number, message: string }}
 */
export const checkEnrollmentTarget = ({ syllabus, registration, season }) => {
  if (!season) return deny(404, __NOT_FOUND("season"));
  if (!sameId(season._id, syllabus.season) || !sameId(season.school, syllabus.school)) {
    return deny(409, REGISTRATION_SEASON_MISMATCH);
  }
  if (!sameId(registration.season, syllabus.season) || !sameId(registration.school, syllabus.school)) {
    return deny(409, REGISTRATION_SEASON_MISMATCH);
  }
  if (!season.isActivated) return deny(409, SEASON_NOT_ACTIVATED);
  return { ok: true };
};

/** 그 수업의 담당 교사이거나 그 학교 관리자인지. 수업이나 수강 문서를 받는다. 수강생 명부와 평가를 담당 화면에서 이미 읽는 사람이다. */
export const isCourseStaff = (user, syllabus) =>
  Boolean(syllabus) &&
  (isSchoolManager(user, syllabus.school) || isCourseTeacher(user, syllabus));

const LIST_FIELDS = ["syllabus", "season", "student"];

/**
 * 수강 목록 쿼리를 받을 수 있는 값만 남긴다. 알려진 필드는 문자열 ObjectId여야 한다.
 *
 * @param {Record<string, unknown>} query req.query
 * @returns {{ ok: true, query: { syllabus?: string, season?: string, student?: string } } | { ok: false, status: number, message: string }}
 */
export const parseEnrollmentListQuery = (query = {}) => {
  const parsed = {};
  for (const field of LIST_FIELDS) {
    if (!(field in query)) continue;
    if (!isObjectIdString(query[field])) return deny(400, FIELD_INVALID(field));
    parsed[field] = query[field];
  }
  return { ok: true, query: parsed };
};

/** 내 수강만 찾는 쿼리인지(student가 나). 이때는 수업·학기를 읽지 않아도 된다. */
export const isOwnEnrollmentQuery = (user, query) => sameId(query?.student, user?._id);

/**
 * 수강 목록을 읽을 수 있는지와 그때 쓸 조건.
 *
 *  - 내 수강(student가 나): 늘 읽는다.
 *  - 수업 명부(syllabus): 그 수업 교사, 그 학교 관리자, 그 학기에 등록된 사람(수업 목록을 보는 사람과 같다).
 *  - 학기 안 한 사람의 수강(season + student): 그 학교 관리자, 그 학기에 등록된 사람(남의 일정 보기와 같다),
 *    그 학생의 학부모(parentOfStudent).
 *  - "그 학기에 등록된 사람"(viewerInSeason)은 교사·학생이다. 학부모 등록은 세지 않는다: 학부모는 자녀의 수강만 본다.
 *  - 학기 전체(season만): 그 학교 관리자.
 *  - 학기·수업 없이 남의 수강이나 전체: 아카데미 관리자만.
 *
 * @param {{
 *   user: { _id: unknown, auth?: string, schools?: unknown[] },
 *   query: { syllabus?: string, season?: string, student?: string },
 *   syllabus?: { school?: unknown, season?: unknown, teachers?: Array<{ _id?: unknown }> } | null,
 *   season?: { school?: unknown } | null,
 *   viewerInSeason?: boolean,
 *   parentOfStudent?: boolean,
 * }} args 컨트롤러가 query.syllabus면 그 수업을, 학기가 정해지면 그 학기와 내 등록 여부를 읽어 넘긴다.
 * @returns {{ ok: true, filter: object } | { ok: false, status: number, message: string }}
 */
export const decideEnrollmentListAccess = ({ user, query, syllabus = null, season = null, viewerInSeason = false, parentOfStudent = false }) => {
  if (!user?._id) return deny(403, PERMISSION_DENIED);
  const filter = { ...query };
  if (isOwnEnrollmentQuery(user, query)) return { ok: true, filter };
  if (query.syllabus && !syllabus) return deny(404, __NOT_FOUND("syllabus"));
  if (query.season && !syllabus && !season) return deny(404, __NOT_FOUND("season"));

  if (syllabus) {
    return isCourseStaff(user, syllabus) || viewerInSeason ? { ok: true, filter } : deny(403, PERMISSION_DENIED);
  }
  if (season) {
    const manager = season.school != null ? isSchoolManager(user, season.school) : user.auth === "admin";
    if (query.student) return manager || viewerInSeason || parentOfStudent ? { ok: true, filter } : deny(403, PERMISSION_DENIED);
    return manager ? { ok: true, filter } : deny(403, PERMISSION_DENIED);
  }
  return user.auth === "admin" ? { ok: true, filter } : deny(403, PERMISSION_DENIED);
};

/** 수강생 본인만 보는 필드. 남의 수강 줄에서는 뺀다(메모는 본인만 고친다: updateMemo). */
const STUDENT_PRIVATE_FIELDS = ["memo", "temp"];

/**
 * 목록 줄에서 남의 개인 필드를 뺀다.
 * @param {object[]} rows lean 문서
 * @param {unknown} viewerId
 */
export const hideOthersPrivateFields = (rows, viewerId) =>
  (rows || []).map((row) => {
    if (sameId(row?.student, viewerId)) return row;
    const copy = { ...row };
    for (const field of STUDENT_PRIVATE_FIELDS) delete copy[field];
    return copy;
  });
