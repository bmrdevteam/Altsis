/**
 * 내 수업 수강생 명단. "2학년 과학 학생들 다 넣어 줘"를 모델이 이름을 하나씩 옮겨 적지 않고
 * 코드가 수강 기록에서 바로 읽는다(2026-12-12 햇살중 측정: 16명 이름을 모델이 옮겨 적어 카드에 실음.
 * 30명 넘는 수업은 한 번에 담기지 않고, 같은 이름이 있으면 엉뚱한 사람이 들어갈 수 있다).
 */

import { Enrollment, Registration, Syllabus } from "../../../models/index.js";
import { teachesCourse } from "./courseRole.js";
import { titlePattern } from "./settingsCatalog.js";

export const ROSTER_LIMIT = 80;

const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();

/** 이번 학기 내가 가르치는 수업 중 이름이 맞는 하나. */
export const pickMyCourse = (courses, query) => {
  const text = String(query || "").trim();
  const exact = courses.filter((row) => squash(row.classTitle) === squash(text));
  if (exact.length === 1) return { course: exact[0] };
  const pattern = titlePattern(text);
  const partial = (exact.length ? exact : courses).filter((row) => pattern?.test(row.classTitle || ""));
  if (partial.length === 1) return { course: partial[0] };
  const names = (partial.length ? partial : courses).slice(0, 8).map((row) => `「${row.classTitle}」`).join(", ");
  if (!courses.length) return { error: "이번 학기 내가 가르치는 수업이 없습니다." };
  return partial.length
    ? { error: `어느 수업인지 사용자에게 물으세요: ${names}.` }
    : { error: `「${text.slice(0, 40)}」 이름의 내 수업이 없습니다. 이번 학기 내 수업: ${names}.` };
};

/**
 * @returns {Promise<{ course?: object, rows?: object[], more?: boolean, error?: string }>}
 *   rows는 findRecipient의 match와 같은 꼴(user, userId, userName, role, grade).
 */
export const loadCourseRoster = async (ctx, query) => {
  const userId = ctx.user?._id;
  const seasonId = ctx.seasonId || ctx.season?._id;
  if (!ctx.academyId || !userId || !seasonId) return { error: "이번 학기를 찾지 못했습니다." };
  const courses = await Syllabus(ctx.academyId)
    .find({ season: seasonId, $or: [{ user: userId }, { "teachers._id": userId }] })
    .select("classTitle user teachers")
    .limit(40)
    .lean();
  const picked = pickMyCourse((courses || []).filter((row) => teachesCourse(row, userId)), query);
  if (!picked.course) return { error: picked.error };
  const enrolled = await Enrollment(ctx.academyId)
    .find({ syllabus: picked.course._id })
    .select("student")
    .sort({ _id: 1 })
    .limit(ROSTER_LIMIT + 1)
    .lean();
  const ids = (enrolled || []).map((row) => row.student).filter(Boolean);
  if (!ids.length) return { error: `「${picked.course.classTitle}」 수업에 수강생이 없습니다.` };
  const regs = await Registration(ctx.academyId)
    .find({ season: seasonId, user: { $in: ids.slice(0, ROSTER_LIMIT) } })
    .select("user userId userName role grade")
    .sort({ userName: 1, _id: 1 })
    .lean();
  return { course: picked.course, rows: regs || [], more: ids.length > ROSTER_LIMIT };
};
