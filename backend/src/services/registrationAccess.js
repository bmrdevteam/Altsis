/**
 * 학기 등록(명단)을 누가 어디까지 읽는지 한곳에서 정한다.
 *
 * 등록 목록(GET /registrations)과 학기 조회(GET /seasons/:_id)의 명단이 같은 판정을 쓴다.
 *
 * 범위:
 *  - 내 등록: 늘 읽는다.
 *  - 한 학교의 등록: 그 학교 관리자와 그 학교 구성원(소속이 있거나 교사·학생으로 등록된 사람).
 *  - 학교를 정하지 않은 조회: 아카데미 관리자만.
 *  - 학부모 전용 계정: 자기 등록과 자녀의 등록만(DB 조건은 parentRegistrationScope).
 * 항목:
 *  - 메모(memos)는 본인만.
 *  - 권한·평가 양식은 본인과 그 학교 관리자만. 다른 구성원은 명단 화면이 쓰는 항목만 받는다.
 *  - 학부모 연결(parents)은 본인, 그 학교 관리자, 그 학생의 학부모만.
 */
import { Registration, Season } from "../models/index.js";
import { FIELD_INVALID, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { findSchoolMembership, isSchoolManager } from "../utils/schoolManager.js";
import { isObjectIdString } from "./enrollmentAccess.js";
import {
  REGISTRATION_ROLES,
  isParentAccount,
  isParentOf,
  parentRegistrationScope,
} from "./parentAccess.js";

const sameId = (a, b) => a != null && b != null && String(a) === String(b);

const deny = (status, message) => ({ ok: false, status, message });

const ID_FIELDS = ["user", "school", "season"];

/** 같은 학교 구성원에게 보이는 항목(보드 멤버 고르기, 사용자 검색, 학생 고르기가 쓴다). */
const MEMBER_FIELDS = [
  "_id",
  "season",
  "school",
  "schoolId",
  "schoolName",
  "year",
  "term",
  "period",
  "isActivated",
  "user",
  "userId",
  "userName",
  "role",
  "grade",
  "group",
  "teacher",
  "teacherId",
  "teacherName",
  "subTeacher",
  "subTeacherId",
  "subTeacherName",
];

/** 학기 조회에 함께 보내는 명단이 읽는 칸. school은 학교 관리자 판정에 쓴다. */
const SEASON_ROSTER_FIELDS = [
  "school",
  "user",
  "userId",
  "userName",
  "role",
  "grade",
  "teacher",
  "teacherId",
  "teacherName",
  "subTeacher",
  "subTeacherId",
  "subTeacherName",
  "group",
  "parents",
];

/**
 * 목록 쿼리를 받을 수 있는 값만 남긴다. 객체·배열(쿼리 연산자)은 거부한다.
 * @param {Record<string, unknown>} [query] req.query
 * @returns {{ ok: true, query: object } | { ok: false, status: number, message: string }}
 */
export const parseRegistrationListQuery = (query = {}) => {
  const parsed = {};
  for (const field of ID_FIELDS) {
    if (!(field in query)) continue;
    if (!isObjectIdString(query[field])) return deny(400, FIELD_INVALID(field));
    parsed[field] = query[field];
  }
  if ("role" in query) {
    if (!REGISTRATION_ROLES.includes(query.role)) return deny(400, FIELD_INVALID("role"));
    parsed.role = query.role;
  }
  return { ok: true, query: parsed };
};

/**
 * 그 학교 명단을 읽을 수 있는 사람인지. 학부모 전용 계정은 통과하되 부른 쪽이 자녀로 좁힌다.
 * @param {{ _id: unknown, academyId: string, auth?: string, schools?: object[] }} user
 * @param {unknown} school
 */
export const canReadSchoolRegistrations = async (user, school) => {
  if (isParentAccount(user) || isSchoolManager(user, school)) return true;
  if (school == null) return false;
  if (findSchoolMembership(user, school)) return true;
  return Boolean(
    await Registration(user.academyId).exists({ school, user: user._id, role: { $ne: "parent" } })
  );
};

/**
 * 등록 한 줄을 보는 사람에 맞춰 남긴다. 학부모 전용 계정이 볼 수 없는 줄은 null.
 * @param {object} viewer req.user
 * @param {object} registration mongoose 문서 또는 평범한 객체
 */
const registrationForViewer = (viewer, registration) => {
  const plain =
    typeof registration?.toObject === "function" ? registration.toObject() : { ...registration };
  if (sameId(plain.user, viewer._id)) return plain;
  delete plain.memos;
  if (isSchoolManager(viewer, plain.school)) return plain;
  const visible = Object.fromEntries(
    MEMBER_FIELDS.filter((field) => field in plain).map((field) => [field, plain[field]])
  );
  if (isParentOf(plain, viewer._id)) return { ...visible, parents: plain.parents };
  return isParentAccount(viewer) ? null : visible;
};

/**
 * 등록 목록을 보는 사람에 맞춰 남긴다.
 * @param {object} viewer req.user
 * @param {object[]} registrations
 */
export const registrationsForViewer = (viewer, registrations) =>
  (registrations || []).map((reg) => registrationForViewer(viewer, reg)).filter(Boolean);

/**
 * 등록 목록 조회(GET /registrations).
 * @returns {Promise<{ status: number, body: { message: string } } | { status: 200, registrations: object[] }>}
 */
export const listRegistrationsFor = async (user, rawQuery) => {
  const parsed = parseRegistrationListQuery(rawQuery);
  if (!parsed.ok) return { status: parsed.status, body: { message: parsed.message } };
  const { query } = parsed;
  const { academyId } = user;

  if (isParentAccount(user)) {
    const found = await Registration(academyId).find({ $and: [query, parentRegistrationScope(user._id)] });
    return { status: 200, registrations: registrationsForViewer(user, found) };
  }

  if (!sameId(query.user, user._id)) {
    const season = query.season
      ? await Season(academyId).findById(query.season).select("school").lean()
      : null;
    if (query.season && !season) return { status: 404, body: { message: __NOT_FOUND("season") } };
    if (!(await canReadSchoolRegistrations(user, season?.school ?? query.school))) {
      return { status: 403, body: { message: PERMISSION_DENIED } };
    }
  }
  const found = await Registration(academyId).find(query);
  return { status: 200, registrations: registrationsForViewer(user, found) };
};

/**
 * 등록 하나 조회(GET /registrations/:_id). 볼 수 없는 등록은 없는 것과 같이 답해 있는지도 드러내지 않는다.
 * @returns {Promise<object|null>}
 */
export const readRegistrationFor = async (user, registrationId) => {
  if (!isObjectIdString(registrationId)) return null;
  const registration = await Registration(user.academyId).findById(registrationId);
  if (!registration) return null;
  if (
    !sameId(registration.user, user._id) &&
    !(await canReadSchoolRegistrations(user, registration.school))
  ) {
    return null;
  }
  return registrationsForViewer(user, [registration])[0] ?? null;
};

/**
 * 학기 조회(GET /seasons/:_id)에 함께 보내는 간략한 명단. 그 학교 사람이 아니면 빈 목록이다.
 * @param {object} user req.user
 * @param {{ _id: unknown, school: unknown }} season
 * @returns {Promise<object[]>}
 */
export const listSeasonRegistrationsFor = async (user, season) => {
  if (!(await canReadSchoolRegistrations(user, season.school))) return [];
  const found = await Registration(user.academyId)
    .find({
      season: season._id,
      ...(isParentAccount(user) ? parentRegistrationScope(user._id) : {}),
    })
    .select(SEASON_ROSTER_FIELDS);
  return registrationsForViewer(user, found);
};
