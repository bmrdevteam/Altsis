/**
 * 안내가 가리키는 기능이 수업 화면의 한 탭에 있고 사용자가 그 수업을 이름으로 말했으면, 메뉴 길을 말로 늘어놓는
 * 대신 그 수업의 그 탭으로 바로 가는 바로가기를 만든다("2학년 과학 수행평가 한꺼번에" → 2학년 과학 평가 탭).
 * 화면 주소는 프런트가 쓰는 꼴 그대로: /courses/mentoring/:id#탭이름 (평가 초안 맡기기와 같은 주소).
 */
import { coursePath } from "./screenPaths.js";
import { Syllabus } from "../../../models/index.js";
import { teachesCourse } from "./courseRole.js";

/** 안내 문서 → 그 기능이 있는 수업 화면 탭. 평가 탭은 담당 교사(멘토)에게만 보인다. */
export const COURSE_TAB_FOR_GUIDE = {
  "user-guide/evaluation.md": "평가",
};

const titleWords = (title) =>
  [...new Set(String(title || "").split(/[\s()[\]·,-]+/).filter((word) => word.length >= 2))];

/** 말에 맞는 수업. named는 수업 이름 낱말이 하나라도 맞았는가(둘이 같이 맞아 못 고른 것과 아예 없는 것을 가른다). */
const courseMatch = (courses = [], message = "") => {
  const text = String(message || "").replace(/\s+/g, "");
  const scored = (courses || []).map((course) => ({
    course,
    n: titleWords(course?.classTitle).filter((word) => text.includes(word)).length,
  }));
  const best = Math.max(0, ...scored.map(({ n }) => n));
  if (!best) return { course: null, named: false };
  const top = scored.filter(({ n }) => n === best);
  return { course: top.length === 1 ? top[0].course : null, named: true };
};

/** 묻는 말이 가장 많이 맞는 수업 하나. 둘 이상이 같이 맞거나 하나도 안 맞으면 고르지 않는다. */
export const courseNamedIn = (courses = [], message = "") => courseMatch(courses, message).course;

/**
 * 이번 턴이 가리키는 수업. 사용자가 이번에 쓴 말 → 모델이 찾은 말 → 바로 앞 Alter 답 순서로 본다.
 * "그럼 이 중에 … 한 번에 채우려면?"처럼 앞 답의 수업을 이어 묻는 말은 수업 이름이 없다(2026-12-12 측정).
 * 앞 말에서 수업 이름이 맞았는데 둘이 겨루면 거기서 멈춘다. 뒤 근거로 하나를 짐작해 고르지 않는다.
 */
export const focusCourse = (courses = [], sources = []) => {
  for (const text of sources) {
    const { course, named } = courseMatch(courses, text);
    if (named) return course;
  }
  return null;
};

export const courseTabPath = (courseId, tab) =>
  `${coursePath("mentoring", courseId)}#${encodeURIComponent(tab)}`;

const loadMentoredCourses = async (ctx) => {
  const userId = ctx.user?._id;
  const seasonId = ctx.seasonId || ctx.season?._id;
  if (!ctx.academyId || !userId || !seasonId) return [];
  const rows = await Syllabus(ctx.academyId)
    .find({ season: seasonId, $or: [{ user: userId }, { "teachers._id": userId }] })
    .select("classTitle user teachers")
    .limit(40)
    .lean();
  return (rows || []).filter((row) => teachesCourse(row, userId));
};

/**
 * @param {object} ctx 도구 ctx(user, academyId, seasonId|season, userMessage, priorAnswer, deps.loadMentoredCourses)
 * @param {string} query 모델이 도구에 넘긴 말
 * @param {string} docKey 답의 근거가 된 안내 문서
 * @returns {Promise<{ kind: "page", title: string, path: string } | null>}
 */
export const courseTabLink = async (ctx = {}, query = "", docKey = "") => {
  const tab = COURSE_TAB_FOR_GUIDE[docKey];
  if (!tab || ctx.registration?.role === "student") return null;
  const load = ctx.deps?.loadMentoredCourses || loadMentoredCourses;
  const course = focusCourse(await load(ctx), [ctx.userMessage ?? ctx.message, query, ctx.priorAnswer]);
  if (!course?._id) return null;
  return { kind: "page", title: `${course.classTitle} ${tab}`.slice(0, 40), path: courseTabPath(course._id, tab) };
};
