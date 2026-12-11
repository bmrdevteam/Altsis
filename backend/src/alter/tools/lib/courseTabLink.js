/**
 * 안내가 가리키는 기능이 수업 화면의 한 탭에 있고 사용자가 그 수업을 이름으로 말했으면, 메뉴 길을 말로 늘어놓는
 * 대신 그 수업의 그 탭으로 바로 가는 바로가기를 만든다("2학년 과학 수행평가 한꺼번에" → 2학년 과학 평가 탭).
 * 화면 주소는 프런트가 쓰는 꼴 그대로: /courses/mentoring/:id#탭이름 (평가 초안 맡기기와 같은 주소).
 */
import { Syllabus } from "../../../models/index.js";
import { teachesCourse } from "./courseRole.js";

/** 안내 문서 → 그 기능이 있는 수업 화면 탭. 평가 탭은 담당 교사(멘토)에게만 보인다. */
export const COURSE_TAB_FOR_GUIDE = {
  "user-guide/evaluation.md": "평가",
};

const titleWords = (title) =>
  [...new Set(String(title || "").split(/[\s()[\]·,-]+/).filter((word) => word.length >= 2))];

/** 묻는 말이 가장 많이 맞는 수업 하나. 둘 이상이 같이 맞거나 하나도 안 맞으면 고르지 않는다. */
export const courseNamedIn = (courses = [], message = "") => {
  const text = String(message || "").replace(/\s+/g, "");
  const scored = (courses || []).map((course) => ({
    course,
    n: titleWords(course?.classTitle).filter((word) => text.includes(word)).length,
  }));
  const best = Math.max(0, ...scored.map(({ n }) => n));
  if (!best) return null;
  const top = scored.filter(({ n }) => n === best);
  return top.length === 1 ? top[0].course : null;
};

export const courseTabPath = (courseId, tab) =>
  `/courses/mentoring/${encodeURIComponent(String(courseId))}#${encodeURIComponent(tab)}`;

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
 * @param {object} ctx 도구 ctx(user, academyId, seasonId|season, deps.loadMentoredCourses)
 * @param {string} message 사용자의 말
 * @param {string} docKey 답의 근거가 된 안내 문서
 * @returns {Promise<{ kind: "page", title: string, path: string } | null>}
 */
export const courseTabLink = async (ctx = {}, message = "", docKey = "") => {
  const tab = COURSE_TAB_FOR_GUIDE[docKey];
  if (!tab || ctx.registration?.role === "student") return null;
  const load = ctx.deps?.loadMentoredCourses || loadMentoredCourses;
  const course = courseNamedIn(await load(ctx), message);
  if (!course?._id) return null;
  return { kind: "page", title: `${course.classTitle} ${tab}`.slice(0, 40), path: courseTabPath(course._id, tab) };
};
