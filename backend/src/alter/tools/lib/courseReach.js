/**
 * 수업을 읽는 범위(#1179). 화면과 같은 규칙: 그 수업의 교사, 또는 그 학교 학교 관리자(아카데미 관리자 포함)는
 * 그 수업의 평가·수강 명부를 본다(controllers/enrollments.findEvaluations, 수업 > 전체 목록).
 *
 * Alter의 수업 읽기 도구는 늘 "내가 교사·개설자인 수업"만 찾았다. 그래서 관리자 계정이 화면에 보이는 「2학년 과학」을
 * 이름으로 물으면 "그 이름의 멘토 수업이 없습니다"로 끝났다. 도구마다 범위를 따로 정하지 않고 여기서 정한다:
 *  - 내 수업을 먼저 본다(관리자도 "내 수업"은 자기 수업이다).
 *  - 이름을 주었는데 내 수업에 없고, 이 학교 학교 관리자면 학교 전체 수업에서 같은 이름을 찾는다(reach "school").
 *  - 수업 목록(교사·시간·강의실·수강 인원/정원·승인 상태)은 그 학기 사람이면 누구나 본다(controllers/syllabuses.find,
 *    수업 > 전체 목록). 그래서 get_my_courses scope "school"과 이름으로 찾은 남의 수업 줄은 교사도 읽는다(#900).
 *    수강 명부·평가는 여전히 그 수업 교사와 학교 관리자만이다.
 */

import { readLine } from "../../core/sayLine.js";
import { Enrollment, Syllabus } from "../../../models/index.js";
import { isSchoolManager } from "../../../utils/schoolManager.js";
import { squashName } from "../../core/nameFilter.js";
import { count, withMustSay } from "../../core/counts.js";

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

/** 맡은 수업이 없는 관리자에게 한 번에 보일 학교 수업 수. */
const SCHOOL_EVALS_MAX = 20;

/** 이 학교 이번 학기 수업 가운데 수강생이 있는 것(이름 순). empty: 수강생이 없어 뺀 수, more: 상한에 걸려 뺀 수. */
export const coursesWithStudents = async ({ academyId, schoolId, seasonId }) => {
  const all = await Syllabus(academyId).find({ season: seasonId, school: schoolId }).select("classTitle").sort({ classTitle: 1, _id: 1 }).lean();
  const taken = new Set((await Enrollment(academyId).distinct("syllabus", { syllabus: { $in: all.map((row) => row._id) } })).map(String));
  const rows = all.filter((row) => taken.has(String(row._id)));
  return { rows: rows.slice(0, SCHOOL_EVALS_MAX), reach: "school", empty: all.length - rows.length, more: Math.max(0, rows.length - SCHOOL_EVALS_MAX) };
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

/** 수업 목록에 보이는 공개 줄. 계획서 원본·교시 구조·내 역할은 뺀다. */
const publicRow = ({ teaches, info, time, ...rest }) => rest;

/**
 * 학교 전체 수업 결과. 「내가 가르치는/개설만 한」으로 나누지 않는다(관리자가 맡지 않은 수업이 대부분이다).
 * 내 수업인지는 코드가 id로 정해 mine으로만 싣는다. 2026-12-16 기준선: 관리자 계정(관리자듀엣)이 교사 이름 「관리자」인
 * 남의 수업 3개를 "선생님이 담당하는 수업"으로 내놓았다. 모델이 이름으로 내 수업을 짐작하지 않게 수를 코드가 센다.
 */
export const schoolCoursesResult = (courses = [], limit = SCHOOL_COURSES_MAX, { who = "" } = {}) => {
  const rows = courses.map((course) => (course?.teaches ? { ...publicRow(course), mine: true } : publicRow(course)));
  const mine = rows.filter((row) => row.mine).length;
  const cut = rows.length >= limit ? ` 앞 ${limit}개만 읽었습니다(더 있을 수 있음).` : "";
  const account = who ? `이 계정(${who})` : "이 계정";
  const own = `이 중 ${account}의 수업(교사·개설자)은 ${mine}개입니다(코드가 셈, mine: true인 줄). mine이 없는 수업은 teachers 이름이 이 계정 이름과 비슷해 보여도 다른 사람 수업이니 내 수업·담당 수업이라 부르지 마세요.`;
  return {
    summary: `이 학교 이번 학기 전체 수업 ${rows.length}개(수업 > 전체 목록과 같음. 내 수업만이 아님).${cut} ${own} 수업마다 teachers·when·room·enrolled(그 수업 전체 수강 인원)를 보이고, 날짜를 물으면 when의 요일로 그 날짜에 있는 수업을 고르세요.`,
    display: readLine(`학교 전체 수업 ${rows.length}개`, "read.schoolCourses", { n: rows.length }),
    count: rows.length,
    courses: rows,
    // 내 수업 수를 답이 지킬 수로 낸다(core/counts). 요약만 주었더니 기준선 4회차에 학교 전체 7개 중 3개를
    // 「담당하신 수업」이라 답했다(ct-my-courses-total). 답이 이 수를 빠뜨리면 한 번 돌려보내 다시 쓰게 한다.
    ...withMustSay([count({ what: `${account}의 수업(교사·개설자)`, n: mine, unit: "개", of: { what: "이 학교 이번 학기 전체 수업", n: rows.length }, more: Boolean(cut) })]),
  };
};

/** 요청에 이름이 나온 수업. 띄어쓰기를 무시하고, 긴 이름부터 맞춰 「과학」이 「2학년 과학」을 가리지 않게 한다. */
export const coursesNamedIn = (courses = [], text = "") => {
  const said = squashName(text);
  const named = courses.filter((c) => squashName(c?.classTitle).length >= 2 && said.includes(squashName(c.classTitle)));
  return named.filter((c) => !named.some((o) => o !== c && squashName(o.classTitle).includes(squashName(c.classTitle))));
};

/**
 * 내 수업 결과에 요청이 이름으로 가리킨 남의 수업을 붙인다(#900).
 * 교사가 「2학년 과학 수강생 몇 명」을 물으면 내 수업에 없어 0명·정보 없음으로 답했다. 수업 목록의 수강 인원은
 * 화면에서 누구나 보는 값이라 그 줄을 붙이고, 명단·평가는 볼 수 없다고 적는다.
 * loadSchool()은 학교 전체 수업 줄(listMyCourses school)을 읽는다. 내 수업 이름이 요청에 있으면 읽지 않는다.
 */
export const withNamedSchoolCourses = async ({ result, mine = [], userMessage = "", loadSchool }) => {
  if (!userMessage || coursesNamedIn(mine, userMessage).length) return result;
  const others = coursesNamedIn((await loadSchool()) || [], userMessage).map(publicRow);
  if (!others.length) return result;
  const names = others.map((c) => `「${c.classTitle}」`).join(", ");
  const note = ` 요청에 나온 수업 중 내 수업이 아닌 것: ${names}. otherCourses는 수업 > 전체 목록과 같은 공개 정보(교사·시간·강의실·enrolled 수강 인원·정원)이니 인원은 이 값으로 답하세요. 수강생 명단·평가는 볼 수 없습니다.`;
  return { ...result, summary: `${result.summary}${note}`, otherCourses: others };
};
