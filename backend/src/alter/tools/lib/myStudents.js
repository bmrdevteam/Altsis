/**
 * 교사 본인이 맡은 학생 명단.
 * - 담임·부담임: 이 학기·이 학교의 학생 등록 중 teacher 또는 subTeacher가 본인인 것.
 * - 수업: 이 학기·이 학교에서 본인이 개설했거나 멘토인 수업의 수강생.
 * 다른 교사의 반, 다른 학교, 다른 학기는 조건에서부터 빠진다.
 * 이름·학년·반과 관계만 돌려준다. 아이디, 연락처, 평가는 넣지 않는다.
 */

import { Enrollment, Registration, Syllabus } from "../../../models/index.js";
import { clip, compact } from "./compact.js";

export const MY_STUDENTS_LIMIT = 60;
const COURSE_LIMIT = 30;
const ENROLLMENT_SCAN = 2000;

const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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
}) => {
  const byStudent = new Map();
  const touch = (id, base) => {
    const key = String(id);
    if (!byStudent.has(key)) byStudent.set(key, { ...base, relations: new Set() });
    return byStudent.get(key);
  };
  const courseQuery = String(course || "").trim().slice(0, 80);
  const wantHomeroom = scope !== "courses" && !courseQuery;
  const wantCourses = scope !== "homeroom";

  if (wantHomeroom) {
    const rows = await Registration(academyId)
      .find({
        season: seasonId,
        school: schoolId,
        role: "student",
        $or: [{ teacher: userId }, { subTeacher: userId }],
      })
      .select("user userName grade group teacher subTeacher")
      .lean();
    for (const row of rows || []) {
      if (!row?.user) continue;
      const entry = touch(row.user, { name: row.userName, grade: row.grade, group: row.group });
      entry.relations.add(String(row.teacher) === String(userId) ? "담임" : "부담임");
    }
  }

  let courseTitles = [];
  if (wantCourses) {
    const filter = {
      season: seasonId,
      school: schoolId,
      $or: [{ user: userId }, { "teachers._id": userId }],
    };
    if (courseQuery) filter.classTitle = { $regex: escapeRegex(courseQuery), $options: "i" };
    const courses = await Syllabus(academyId)
      .find(filter)
      .select("classTitle")
      .limit(COURSE_LIMIT)
      .lean();
    const titleOf = new Map((courses || []).map((row) => [String(row._id), row.classTitle]));
    courseTitles = (courses || []).map((row) => clip(row.classTitle, 60)).filter(Boolean);
    if (titleOf.size) {
      const enrolled = await Enrollment(academyId)
        .find({ syllabus: { $in: [...titleOf.keys()] } })
        .select("syllabus student studentName grade")
        .limit(ENROLLMENT_SCAN)
        .lean();
      for (const row of enrolled || []) {
        if (!row?.student) continue;
        const entry = touch(row.student, { name: row.studentName, grade: row.grade });
        const title = clip(titleOf.get(String(row.syllabus)), 60);
        if (title) entry.relations.add(title);
      }
    }
  }

  const all = [...byStudent.values()]
    .map((row) =>
      compact({
        name: clip(row.name, 30),
        grade: clip(row.grade, 12),
        group: clip(row.group, 20),
        relations: [...row.relations].slice(0, 6),
      })
    )
    .filter((row) => row.name)
    .sort((a, b) => `${a.grade || ""} ${a.name}`.localeCompare(`${b.grade || ""} ${b.name}`, "ko"));
  const cap = Math.max(1, Math.min(MY_STUDENTS_LIMIT, Number(limit) || MY_STUDENTS_LIMIT));
  return {
    total: all.length,
    students: all.slice(0, cap),
    courses: courseTitles,
    courseQuery,
  };
};
