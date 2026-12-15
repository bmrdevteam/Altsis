/**
 * 수업을 읽는 범위(#1179). 화면과 같은 규칙: 그 수업의 교사, 또는 그 학교 학교 관리자(아카데미 관리자 포함)는
 * 그 수업의 평가·수강 명부를 본다(controllers/enrollments.findEvaluations, 수업 > 전체 목록).
 *
 * Alter의 수업 읽기 도구는 늘 "내가 교사·개설자인 수업"만 찾았다. 그래서 관리자 계정이 화면에 보이는 「2학년 과학」을
 * 이름으로 물으면 "그 이름의 멘토 수업이 없습니다"로 끝났다. 도구마다 범위를 따로 정하지 않고 여기서 정한다:
 *  - 내 수업을 먼저 본다(관리자도 "내 수업"은 자기 수업이다).
 *  - 이름을 주었는데 내 수업에 없고, 이 학교 학교 관리자면 학교 전체 수업에서 같은 이름을 찾는다(reach "school").
 *  - 이름 없이 학교 전체를 보는 것(get_my_courses scope "school")도 학교 관리자만.
 */

import { Enrollment, Syllabus } from "../../../models/index.js";
import { isSchoolManager } from "../../../utils/schoolManager.js";

/** 이 학교 수업을 모두 읽을 수 있는지(화면 규칙과 같음). */
export const readsSchoolCourses = (user, schoolId) => Boolean(schoolId) && isSchoolManager(user, schoolId);

/** 내 수업 조건: 개설자이거나 교사. */
export const ownCourses = (userId) => ({ $or: [{ user: userId }, { "teachers._id": userId }] });

/** 학교 전체에서 찾은 결과에 붙이는 말. 답이 "내 수업"이라 부르지 않게 한다. */
export const SCHOOL_REACH_NOTE = "내 수업에는 없어 학교 관리자 권한으로 이 학교 전체 수업에서 찾았습니다(내 수업이라 부르지 마세요).";

/**
 * 이름으로 수업 찾기. find(filter)는 Syllabus 조회(시험에서는 대역).
 * @param {{ find: (filter: object) => Promise<object[]>, base: object, own: object, title?: object|null, schoolWide?: boolean }} args
 * @returns {Promise<{ rows: object[], reach: "mine"|"school" }>}
 */
export const findCoursesInReach = async ({ find, base, own, title = null, schoolWide = false }) => {
  const named = title ? { classTitle: title } : {};
  const mine = (await find({ ...base, ...own, ...named })) || [];
  if (mine.length || !title || !schoolWide) return { rows: mine, reach: "mine" };
  const school = (await find({ ...base, ...named })) || [];
  return school.length ? { rows: school, reach: "school" } : { rows: mine, reach: "mine" };
};

/** get_my_courses가 읽는 수업 줄과 수업마다 수강생 수. school이면 이 학교 이번 학기 전체 수업(전체 수업 목록과 같음). */
export const loadCourseRows = async ({ academyId, schoolId, seasonId, userId, limit, school = false }) => {
  const rows = await Syllabus(academyId)
    .find({ season: seasonId, school: schoolId, ...(school ? {} : ownCourses(userId)) })
    .select("classTitle classroom time user teachers info limit")
    .sort(school ? { classTitle: 1, _id: 1 } : undefined)
    .limit(limit)
    .lean();
  const ids = (rows || []).map((row) => row._id);
  const counts = new Map();
  if (ids.length) {
    const grouped = await Enrollment(academyId).aggregate([{ $match: { syllabus: { $in: ids } } }, { $group: { _id: "$syllabus", n: { $sum: 1 } } }]);
    for (const row of grouped || []) counts.set(String(row._id), row.n || 0);
  }
  return { rows: rows || [], counts };
};

/** get_my_courses scope "school"에서 읽는 수업 수 상한(전체 수업 목록 한 화면). */
export const SCHOOL_COURSES_MAX = 60;

/** 학교 전체 수업 결과. 「내가 가르치는/개설만 한」으로 나누지 않는다(관리자가 맡지 않은 수업이 대부분이다). */
export const schoolCoursesResult = (courses = [], limit = SCHOOL_COURSES_MAX) => {
  const rows = courses.map(({ teaches, info, time, ...rest }) => rest);
  const cut = rows.length >= limit ? ` 앞 ${limit}개만 읽었습니다(더 있을 수 있음).` : "";
  return {
    summary: `이 학교 이번 학기 전체 수업 ${rows.length}개(학교 관리자 권한, 수업 > 전체 목록과 같음. 내 수업만이 아님).${cut} 수업마다 teachers·when·room·enrolled를 보이고, 날짜를 물으면 when의 요일로 그 날짜에 있는 수업을 고르세요.`,
    display: `학교 전체 수업 ${rows.length}개`,
    count: rows.length,
    courses: rows,
  };
};
