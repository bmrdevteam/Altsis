/**
 * 수강 규칙(services/enrollmentAccess.js)에 필요한 문서를 읽고 판정을 적용한다.
 * 판정은 enrollmentAccess가 DB 없이 하고, 여기서는 읽기만 맡는다. 컨트롤러(controllers/enrollments.js)가 부른다.
 */

import _ from "lodash";
import { Enrollment, Registration, Season, Syllabus } from "../models/index.js";
import {
  checkEnrollmentTarget,
  decideEnrollmentListAccess,
  hideOthersPrivateFields,
  isCourseStaff,
  isOwnEnrollmentQuery,
  parseEnrollmentListQuery,
} from "./enrollmentAccess.js";
import { PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { studentEvaluation, studentEvaluationLabelsBySeason } from "../utils/docData.js";

const statusError = ({ status, message }) => Object.assign(new Error(message), { status });

/**
 * 수강신청 대상의 학기를 읽고, 등록·수업·학기가 같은 학기·학교이며 학기가 열려 있는지 확인한다.
 * 맞지 않으면 status가 붙은 Error를 던진다(수강신청 큐가 그대로 응답한다).
 *
 * @param {string} academyId
 * @param {object} syllabus Syllabus 문서
 * @param {object} registration Registration 문서
 * @returns {Promise<object>} 학기 문서(school, isActivated, maxCredit)
 */
export const loadOpenEnrollmentSeason = async (academyId, syllabus, registration) => {
  const season = await Season(academyId).findById(syllabus.season).select("school isActivated maxCredit");
  const target = checkEnrollmentTarget({ syllabus, registration, season });
  if (!target.ok) throw statusError(target);
  return season;
};

/**
 * 수강 목록을 읽을 수 있는지와 그때 쓸 조건. 판정에 필요한 문서를 읽어 decideEnrollmentListAccess에 넘긴다.
 * 수강 목록 조회와 남의 캘린더에 수업 채우기(services/enrollmentCalendarSync.js)가 함께 쓴다.
 *
 * @param {{ _id: unknown, academyId: string, auth?: string, schools?: unknown[] }} user req.user
 * @param {{ syllabus?: string, season?: string, student?: string }} query parseEnrollmentListQuery를 지난 조건
 * @returns {Promise<{ ok: true, filter: object } | { ok: false, status: number, message: string }>}
 */
export const enrollmentListAccessFor = async (user, query) => {
  const { academyId } = user;
  const own = isOwnEnrollmentQuery(user, query);

  const syllabus =
    !own && query.syllabus ? await Syllabus(academyId).findById(query.syllabus).select("school season teachers").lean() : null;
  const seasonId = own ? null : syllabus?.season ?? query.season;
  const season = !syllabus && seasonId ? await Season(academyId).findById(seasonId).select("school").lean() : null;
  // 학부모 등록은 "그 학기 구성원"으로 세지 않는다. 학부모는 자녀의 수강만 읽는다.
  const viewerInSeason = seasonId
    ? Boolean(await Registration(academyId).exists({ season: seasonId, user: user._id, role: { $ne: "parent" } }))
    : false;
  const parentOfStudent =
    !viewerInSeason && seasonId && query.student
      ? Boolean(await Registration(academyId).exists({ season: seasonId, user: query.student, "parents.user": user._id }))
      : false;

  return decideEnrollmentListAccess({ user, query, syllabus, season, viewerInSeason, parentOfStudent });
};

/**
 * 수강 목록 조회. 쿼리를 그대로 넘기지 않고 읽을 범위를 정한 뒤 읽는다.
 *
 * @param {{ _id: unknown, academyId: string, auth?: string, schools?: unknown[] }} user req.user
 * @param {Record<string, unknown>} rawQuery req.query
 * @returns {Promise<{ status: number, body: object }>}
 */
export const listEnrollmentsFor = async (user, rawQuery) => {
  const parsed = parseEnrollmentListQuery(rawQuery);
  if (!parsed.ok) return { status: parsed.status, body: { message: parsed.message } };
  const access = await enrollmentListAccessFor(user, parsed.query);
  if (!access.ok) return { status: access.status, body: { message: access.message } };

  const enrollments = await Enrollment(user.academyId).find(access.filter).select("-evaluation").lean();
  return { status: 200, body: { enrollments: hideOthersPrivateFields(enrollments, user._id) } };
};

/**
 * 수강 하나 조회(GET /enrollments/:_id). 내용은 본인만 읽는다(평가는 학생에게 열린 항목만).
 * 담당 교사와 학교 관리자에게는 어느 수업인지(_id, syllabus)만 준다: 수강 링크를 연 화면이 담당 화면으로 보낸다.
 *
 * @param {{ _id: unknown, academyId: string, auth?: string, schools?: unknown[] }} user req.user
 * @param {string} enrollmentId
 * @returns {Promise<{ status: number, body: object }>}
 */
export const readEnrollmentFor = async (user, enrollmentId) => {
  const { academyId } = user;
  const enrollment = await Enrollment(academyId).findById(enrollmentId);
  if (!enrollment) return { status: 404, body: { message: __NOT_FOUND("enrollment") } };

  if (!isOwnEnrollmentQuery(user, enrollment)) {
    const syllabus = await Syllabus(academyId).findById(enrollment.syllabus).select("school teachers").lean();
    return isCourseStaff(user, syllabus)
      ? { status: 200, body: { enrollment: { _id: enrollment._id, syllabus: enrollment.syllabus } } }
      : { status: 403, body: { message: PERMISSION_DENIED } };
  }

  const registration = await Registration(academyId).findOne({ season: enrollment.season, user: user._id });
  if (!registration) return { status: 404, body: { message: __NOT_FOUND("registration") } };
  // 학생에게 열린 항목은 평가 목록(studentEvaluations.js)과 같이 학기 양식으로 정한다. 등록에 복사해 둔 양식은 비어 있을 수 있다.
  const season = await Season(academyId).findById(enrollment.season).select("formEvaluation").lean();
  enrollment.evaluation = studentEvaluation(enrollment, studentEvaluationLabelsBySeason(season ? [season] : []));
  return { status: 200, body: { enrollment } };
};

/**
 * 한 학생의 한 학기 수강과 그 수업들(GET /syllabuses?season&student).
 * 누구의 수강을 어디까지 보는지는 수강 목록(listEnrollmentsFor)과 같은 판정 하나를 쓴다.
 *
 * @param {{ _id: unknown, academyId: string, auth?: string, schools?: unknown[] }} user req.user
 * @param {Record<string, unknown>} rawQuery req.query
 * @returns {Promise<{ status: number, body: object }>}
 */
export const listStudentCoursesFor = async (user, rawQuery) => {
  const { status, body } = await listEnrollmentsFor(user, _.pick(rawQuery, ["season", "student"]));
  if (status !== 200) return { status, body };
  const enrollments = body.enrollments.map((enrollment) => _.omit(enrollment, "info"));
  const syllabuses = await Syllabus(user.academyId)
    .find({ _id: { $in: enrollments.map((enrollment) => enrollment.syllabus) } })
    .select("-info");
  return { status, body: { syllabuses, enrollments } };
};
