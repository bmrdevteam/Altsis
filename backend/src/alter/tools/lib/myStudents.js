/**
 * 교사 본인이 맡은 학생 명단.
 * - 담임·부담임: 이 학기·이 학교의 학생 등록 중 teacher 또는 subTeacher가 본인인 것.
 * - 수업: 이 학기·이 학교에서 본인이 개설했거나 멘토인 수업의 수강생.
 * 다른 교사의 반, 다른 학교, 다른 학기는 조건에서부터 빠진다.
 * 이름·학년·반과 관계만 돌려준다. 아이디, 연락처, 평가는 넣지 않는다.
 * 결과는 도구 결과 상한(MAX_TOOL_RESULT_CHARS) 안에 들도록 여기서 줄인다.
 * 상한을 넘으면 finalize가 JSON을 문자열로 잘라 명단이 통째로 사라진다.
 */

import { Enrollment, Registration, Syllabus } from "../../../models/index.js";
import { MAX_TOOL_RESULT_CHARS } from "../../core/limits.js";
import { clip, compact } from "./compact.js";
import { teachesCourse } from "./courseRole.js";
import { findCoursesInReach, ownCourses } from "./courseReach.js";

export const MY_STUDENTS_LIMIT = 200;
const COURSE_LIMIT = 30;
const ENROLLMENT_SCAN = 2000;
const RELATIONS_PER_STUDENT = 4;
const TITLE_CHARS = 40;
/** 요약·수업 목록 몫을 남긴 명단 예산. */
const STUDENTS_BUDGET = MAX_TOOL_RESULT_CHARS - 1500;

const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const RELATION_RANK = { 담임: 0, 부담임: 1 };

/** 담임·부담임 학생을 먼저, 그다음 학년·반·이름 순. 잘릴 때 담임 반이 먼저 남는다. */
const byRelevance = (a, b) => {
  const rank = (row) => Math.min(...row.relations.map((name) => RELATION_RANK[name] ?? 2), 2);
  return (
    rank(a) - rank(b) ||
    `${a.grade || "~"} ${a.group || "~"} ${a.name}`.localeCompare(`${b.grade || "~"} ${b.group || "~"} ${b.name}`, "ko")
  );
};

const isHomeroom = (row) => (row.relations || []).some((name) => name === "담임" || name === "부담임");

/**
 * 학년별로 담임·부담임 반 학생과 수업에서만 만나는 학생 수를 센다. 명단이 예산에서 잘려도 셈은 전체로 한다.
 * 9차 측정: "담임이거나 가르치는 학생 학년별로"에 학년별 합계만 답하고 담임반과 수업 학생을 나누지 않았다.
 * 모델이 관계를 하나하나 세지 않게 코드가 센다.
 * @returns {{ grade: string, homeroom: number, coursesOnly: number }[]} 학년 순, 학년 없는 학생은 맨 뒤
 */
export const gradeCounts = (rows = []) => {
  const byGrade = new Map();
  for (const row of rows || []) {
    const grade = String(row?.grade || "").trim();
    if (!byGrade.has(grade)) byGrade.set(grade, { grade, homeroom: 0, coursesOnly: 0 });
    const entry = byGrade.get(grade);
    if (isHomeroom(row)) entry.homeroom += 1;
    else entry.coursesOnly += 1;
  }
  return [...byGrade.values()].sort((a, b) => {
    if (!a.grade !== !b.grade) return a.grade ? -1 : 1;
    return a.grade.localeCompare(b.grade, "ko", { numeric: true });
  });
};

/**
 * 수업마다 수강생 수. 학생 한 명의 관계를 몇 개로 자르기 전에 센다.
 * 사용자가 한 수업을 말했는데 모델이 수업을 좁히지 않고 불렀을 때, 꼭 전할 사실을 그 수업 기준으로 만들려고 쓴다.
 * @returns {Record<string, number>}
 */
export const courseCounts = (rows = []) => {
  const out = {};
  for (const row of rows || []) {
    for (const title of new Set(row?.relations || [])) {
      if (title === "담임" || title === "부담임") continue;
      out[title] = (out[title] || 0) + 1;
    }
  }
  return out;
};

/** 앞에서부터 예산 안에 드는 만큼만 남긴다. */
const fitBudget = (rows, budget = STUDENTS_BUDGET) => {
  const kept = [];
  let used = 2;
  for (const row of rows) {
    const size = JSON.stringify(row).length + 1;
    if (used + size > budget) break;
    kept.push(row);
    used += size;
  }
  return kept;
};

/**
 * @param {{ academyId: string, schoolId: object, seasonId: string, userId: object, scope?: "homeroom"|"courses"|"all", course?: string, limit?: number }} input
 */
export const listMyStudents = async ({
  academyId,
  schoolId,
  seasonId,
  userId,
  scope = "all",
  course = "",
  limit = MY_STUDENTS_LIMIT,
  schoolWide = false,
}) => {
  const byStudent = new Map();
  const touch = (id) => {
    const key = String(id);
    if (!byStudent.has(key)) byStudent.set(key, { id, relations: new Set() });
    return byStudent.get(key);
  };
  const courseQuery = String(course || "").trim().slice(0, 80);
  // 수업 이름을 주면 그 수업 수강생만 본다. scope보다 우선한다.
  const wantHomeroom = !courseQuery && scope !== "courses";
  const wantCourses = Boolean(courseQuery) || scope !== "homeroom";
  let partial = false;

  if (wantHomeroom) {
    const rows = await Registration(academyId)
      .find({
        season: seasonId,
        school: schoolId,
        role: "student",
        $or: [{ teacher: userId }, { subTeacher: userId }],
      })
      .select("user teacher")
      .lean();
    for (const row of rows || []) {
      if (!row?.user) continue;
      touch(row.user).relations.add(String(row.teacher) === String(userId) ? "담임" : "부담임");
    }
  }

  let courseTitles = [];
  let reach = "mine";
  if (wantCourses) {
    // 이름을 준 수업이 내 수업에 없으면 학교 관리자는 학교 전체에서 찾는다(#1179, lib/courseReach.js).
    const { rows: courses, reach: found } = await findCoursesInReach({
      find: (filter) => Syllabus(academyId).find(filter).select("classTitle user teachers").sort({ classTitle: 1, _id: 1 }).limit(COURSE_LIMIT + 1).lean(),
      base: { season: seasonId, school: schoolId },
      own: ownCourses(userId),
      title: courseQuery ? { $regex: escapeRegex(courseQuery), $options: "i" } : null,
      schoolWide,
    });
    reach = found;
    if ((courses || []).length > COURSE_LIMIT) partial = true;
    // 개설만 하고 다른 선생님이 가르치는 수업의 수강생은 내 학생이 아니다(학교 전체에서 찾은 수업은 그 수업 그대로).
    const kept = (courses || []).slice(0, COURSE_LIMIT).filter((row) => reach === "school" || teachesCourse(row, userId));
    const titleOf = new Map(kept.map((row) => [String(row._id), clip(row.classTitle, TITLE_CHARS)]));
    courseTitles = [...titleOf.values()].filter(Boolean);
    if (titleOf.size) {
      const enrolled = await Enrollment(academyId)
        .find({ syllabus: { $in: [...titleOf.keys()] } })
        .select("syllabus student")
        .sort({ _id: 1 })
        .limit(ENROLLMENT_SCAN + 1)
        .lean();
      if ((enrolled || []).length > ENROLLMENT_SCAN) partial = true;
      for (const row of (enrolled || []).slice(0, ENROLLMENT_SCAN)) {
        if (!row?.student) continue;
        const title = titleOf.get(String(row.syllabus));
        const entry = touch(row.student);
        if (title) entry.relations.add(title);
      }
    }
  }

  // 이름·학년·반은 이 학기·이 학교 등록에서 한 번에 읽는다. 등록이 없는 수강생은 수강 기록의 이름을 쓴다.
  const ids = [...byStudent.values()].map((row) => row.id);
  const profile = new Map();
  if (ids.length) {
    const regs = await Registration(academyId)
      .find({ season: seasonId, school: schoolId, role: "student", user: { $in: ids } })
      .select("user userName grade group")
      .lean();
    for (const row of regs || []) profile.set(String(row.user), row);
    const missing = ids.filter((id) => !profile.has(String(id)));
    if (missing.length) {
      const fallback = await Enrollment(academyId)
        .find({ season: seasonId, student: { $in: missing } })
        .select("student studentName studentGrade")
        .lean();
      for (const row of fallback || []) {
        const key = String(row.student);
        if (!profile.has(key)) profile.set(key, { userName: row.studentName, grade: row.studentGrade });
      }
    }
  }

  const all = [...byStudent.entries()]
    .map(([key, row]) => {
      const info = profile.get(key) || {};
      return {
        name: clip(info.userName, 30),
        grade: clip(info.grade, 12),
        group: clip(info.group, 20),
        relations: [...row.relations],
      };
    })
    .filter((row) => row.name)
    .sort(byRelevance)
    .map((row) => compact({ ...row, relations: row.relations.slice(0, RELATIONS_PER_STUDENT) }));
  const cap = Math.max(1, Math.min(MY_STUDENTS_LIMIT, Number(limit) || MY_STUDENTS_LIMIT));
  const counts = gradeCounts(all);
  const byCourse = courseCounts(all);
  const students = fitBudget(all.slice(0, cap));
  return {
    total: all.length,
    counts,
    byCourse,
    students,
    partial,
    courses: fitBudget(courseTitles, 1000),
    courseQuery,
    reach,
  };
};
