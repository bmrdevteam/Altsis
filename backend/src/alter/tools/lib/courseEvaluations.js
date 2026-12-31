/**
 * 교사 본인이 멘토인 수업의 평가 입력 현황.
 * - 수업: 이번 학기·이 학교에서 Syllabus.teachers에 본인이 있는 수업. 평가 화면(findEvaluations)과 같은 기준이라
 *   개설만 하고 멘토가 아닌 수업은 빠진다.
 * - 항목: 학기 평가 양식(등록 스냅샷이 있으면 그것) 중 교사가 볼 수 있는 항목(auth.view.teacher !== false).
 * - 학생이 쓰는 항목(자기평가 등)은 교사의 빈 평가와 섞이지 않게 by:"학생"·studentMissing으로 따로 둔다.
 * - 기본은 항목별 입력 수와 학생별 빈 항목만. 평가 글은 includeText이고 수업이 하나로 정해졌을 때만 짧게 넣는다.
 * 결과는 도구 결과 상한 안에 들도록 여기서 줄인다.
 */

import { Enrollment, Registration, Season, Syllabus } from "../../../models/index.js";
import {
  isStudentEditableField,
  isTeacherEditableField,
  resolveFormEvaluation,
} from "../../../utils/evaluationForm.js";
import { evaluationText } from "../../../utils/evaluationText.js";
import { MAX_TOOL_RESULT_CHARS } from "../../core/limits.js";
import { clip, compact } from "./compact.js";
import { levelsOf } from "./levelCounts.js";
import { coursesWithStudents, findCoursesInReach } from "./courseReach.js";

/**
 * 수강생 중 학년이 다른 학생. 모델이 "수강생 명단에 있는가"를 학년 명단으로 다시 맞춰 1학년 수강생을 "아니요"로 적었다(#811).
 * 평가 표의 학생은 그 수업 수강 명부 자체라 학년과 상관없이 수강생이다. 가장 많은 학년과 다른 학생을 코드가 알린다.
 */
export const otherGradeStudents = (rows = [], limit = 10) => {
  const count = new Map();
  for (const row of rows) {
    const grade = String(row?.grade ?? "").trim();
    if (grade) count.set(grade, (count.get(grade) || 0) + 1);
  }
  if (count.size < 2) return undefined;
  const main = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const others = rows
    .filter((row) => String(row?.grade ?? "").trim() && String(row.grade).trim() !== main)
    .map((row) => ({ name: clip(row.name, 30), grade: clip(row.grade, 12) }));
  return { main, students: others.slice(0, limit), count: others.length };
};

const COURSE_LIMIT = 10;
const COURSE_SCAN = 200;
const DETAIL_SCAN = 500;
const ITEM_LIMIT = 20;
const TEXT_CHARS = 150;
const STUDENT_LIMIT = 60;
const BUDGET = MAX_TOOL_RESULT_CHARS - 1500;
// 평가는 암호화 필드다. 암호문(_ct)과 인증값(_ac)을 같이 골라 읽어야 풀린다.
const ENROLLMENT_FIELDS = "syllabus studentName studentGrade +evaluation _ct _ac";

const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const filled = (value) => {
  if (value == null) return false;
  if (typeof value === "string") return value.trim() !== "";
  if (Array.isArray(value)) return value.length > 0;
  return true;
};

const asText = (raw) => {
  const value = evaluationText(raw);
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return "";
  }
};

/** 교사가 볼 수 있는 평가 항목 이름. 양식이 없으면 null(있는 값 전부). */
export const teacherEvalLabels = (formEvaluation) => {
  const items = Array.isArray(formEvaluation) ? formEvaluation : [];
  if (!items.length) return null;
  return items
    .filter((item) => item?.label && item?.auth?.view?.teacher !== false)
    .map((item) => String(item.label));
};

/**
 * 학생만 쓰는 항목 이름. 누가 쓰는지는 앱의 평가 화면·할 일 배지와 같은 판단(utils/evaluationForm)을 쓴다.
 * 여기서 따로 정하면 Alter의 '빈 평가' 수가 화면·할 일과 어긋난다. 양식이 없으면 빈 집합.
 */
export const studentEvalLabels = (formEvaluation) => {
  const items = Array.isArray(formEvaluation) ? formEvaluation : [];
  return new Set(
    items
      .filter((item) => isStudentEditableField(item) && !isTeacherEditableField(item))
      .map((item) => String(item.label))
  );
};

const fitBudget = (rows, budget) => {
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

const loadLabels = async ({ academyId, seasonId, userId }) => {
  const [season, registration] = await Promise.all([
    Season(academyId).findById(seasonId).select("formEvaluation").lean(),
    Registration(academyId).findOne({ season: seasonId, user: userId }).select("formEvaluation").lean(),
  ]);
  const form = resolveFormEvaluation(registration?.formEvaluation, season?.formEvaluation);
  return { labels: teacherEvalLabels(form), byStudent: studentEvalLabels(form) };
};

/** 빈 항목을 교사가 쓸 것(missing)과 학생이 쓸 것(studentMissing)으로 나눈다. */
const splitMissing = (labels, evaluation, byStudent) => {
  const empty = labels.filter((label) => !filled(evaluation[label]));
  const studentMissing = empty.filter((label) => byStudent.has(label)).map((label) => clip(label, 30));
  const missing = empty.filter((label) => !byStudent.has(label)).map((label) => clip(label, 30));
  return { missing: missing.length ? missing : undefined, studentMissing: studentMissing.length ? studentMissing : undefined };
};

const readRows = async ({ academyId, syllabusId, limit }) => {
  const docs = await Enrollment(academyId)
    .find({ syllabus: syllabusId })
    .select(ENROLLMENT_FIELDS)
    .sort({ studentName: 1, _id: 1 })
    .limit(limit + 1);
  return {
    partial: docs.length > limit,
    rows: docs.slice(0, limit).map((doc) => ({
      name: doc.studentName,
      grade: doc.studentGrade,
      evaluation: doc.evaluation && typeof doc.evaluation === "object" ? doc.evaluation : {},
    })),
  };
};

/**
 * 양식이 없을 때 기준 항목: 교사의 이번 학기 수업(목록과 같은 순서·상한)에서 쓰인 항목 전체.
 * 한 수업만 보면 그 수업에서 아무도 채우지 않은 항목이 빠져, 목록에서는 비었다던 항목이 상세에서는 안 보인다.
 */
const usedLabels = async ({ academyId, schoolId, seasonId, userId }) => {
  const courses = await Syllabus(academyId)
    .find({ season: seasonId, school: schoolId, "teachers._id": userId })
    .select("_id")
    .sort({ classTitle: 1, _id: 1 })
    .limit(COURSE_LIMIT)
    .lean();
  if (!courses.length) return [];
  const docs = await Enrollment(academyId)
    .find({ syllabus: { $in: courses.map((row) => row._id) } })
    .select(ENROLLMENT_FIELDS)
    .limit(COURSE_SCAN * 2);
  const keys = new Set();
  for (const doc of docs) {
    if (doc.evaluation && typeof doc.evaluation === "object") Object.keys(doc.evaluation).forEach((key) => keys.add(key));
  }
  return [...keys];
};

/**
 * 수업 이름 찾기용 정규화. 사용자가 「」·따옴표·물음표를 붙이거나("ai는 무엇인가?"),
 * 저장된 이름 끝에 공백이 있어도 같은 수업으로 본다(2026-12-10 사용 테스트).
 */
/** 숫자로 읽히는 입력값(점수). 글 평가·선택 칸은 null. */
const asNumber = (value) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = typeof value === "string" ? value.trim() : "";
  return text && /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : null;
};

/**
 * 점수 항목이면 평균·최저·최고를 코드가 센다(입력된 값이 모두 숫자일 때만). 평균을 모델이 셈하지 않게 한다
 * (계획 4단계 수 대조 공통). 7단계 측정: 「학생 평균 점수 알려 줘」에 평균을 낼 도구가 없다고 답했다.
 */
export const numberStats = (values = []) => {
  const given = values.filter(filled);
  const numbers = given.map(asNumber);
  if (!given.length || numbers.some((one) => one === null)) return {};
  const sum = numbers.reduce((total, one) => total + one, 0);
  return { average: Math.round((sum / numbers.length) * 10) / 10, min: Math.min(...numbers), max: Math.max(...numbers) };
};

export const normalizeCourseQuery = (value) =>
  String(value || "")
    .replace(/[「」『』"'“”‘’`]/g, " ")
    .replace(/[?？!！.。]+\s*$/g, "")
    .replace(/\s*(수업|과목)\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();

const squash = (value) => normalizeCourseQuery(value).replace(/\s+/g, "").toLowerCase();

/** 공백 차이를 무시하는 부분 일치 정규식. */
export const courseTitlePattern = (query) =>
  normalizeCourseQuery(query)
    .split(" ")
    .filter(Boolean)
    .map((part) => [...part].map(escapeRegex).join("\\s*"))
    .join("\\s*");

const sameTitle = (a, b) => squash(a) === squash(b);

/**
 * @param {{ academyId: string, schoolId: object, seasonId: string, userId: object, course?: string, student?: string, includeText?: boolean }} input
 */
export const loadCourseEvaluations = async ({
  academyId,
  schoolId,
  seasonId,
  userId,
  course = "",
  student = "",
  includeText = false,
  schoolWide = false,
  wholeSchool = false, // 맡은 수업이 없는 학교 관리자가 수업 이름 없이 물었을 때(getCourseEvaluations.tool.js)
}) => {
  const courseQuery = normalizeCourseQuery(course).slice(0, 80);
  const studentQuery = String(student || "").trim().slice(0, 30);
  // 내가 교사인 수업을 먼저 보고, 이름이 거기 없으면 학교 관리자는 학교 전체에서 찾는다(#1179, lib/courseReach.js).
  const { rows: found, reach, empty = 0, more = 0 } = await (wholeSchool ? coursesWithStudents({ academyId, schoolId, seasonId }) : findCoursesInReach({
    find: (filter) => Syllabus(academyId).find(filter).select("classTitle").sort({ classTitle: 1, _id: 1 }).limit(COURSE_LIMIT + 1).lean(),
    base: { season: seasonId, school: schoolId },
    own: { "teachers._id": userId },
    title: courseQuery ? { $regex: courseTitlePattern(courseQuery), $options: "i" } : null,
    schoolWide,
  }));
  // 이름이 정확히 같은 수업이 있으면 그것만 본다("국어"와 "국어 심화").
  const exact = courseQuery ? found.filter((row) => sameTitle(row.classTitle, courseQuery)) : [];
  const courses = exact.length ? exact : found;
  const partialCourses = more > 0 || (!wholeSchool && !exact.length && courses.length > COURSE_LIMIT);
  const kept = wholeSchool ? courses : courses.slice(0, COURSE_LIMIT);
  if (!kept.length) return { courses: [], courseQuery, labels: [] };

  const { labels, byStudent } = await loadLabels({ academyId, seasonId, userId });
  const detail = kept.length === 1;
  const loaded = await Promise.all(
    kept.map(async (row) => {
      const [enrolled, read] = await Promise.all([
        Enrollment(academyId).countDocuments({ syllabus: row._id }),
        readRows({ academyId, syllabusId: row._id, limit: detail ? DETAIL_SCAN : COURSE_SCAN }),
      ]);
      return { row, enrolled, ...read };
    })
  );

  const seen = [...new Set(loaded.flatMap((item) => item.rows.flatMap((row) => Object.keys(row.evaluation))))];
  const fallback =
    !labels && kept.length === 1 ? await usedLabels({ academyId, schoolId, seasonId, userId }) : [];
  const allLabels = labels || [...new Set([...seen, ...fallback])];
  const shownLabels = allLabels.slice(0, ITEM_LIMIT);
  const moreItems = allLabels.length - shownLabels.length;

  const summaries = loaded.map(({ row, enrolled, rows, partial }) =>
    compact({
      classTitle: clip(row.classTitle, 60),
      enrolled,
      // 수강생이 많아 일부만 읽었으면 입력 수는 읽은 학생 기준이다.
      counted: partial ? rows.length : undefined,
      // 남은 수(left)를 서버가 센다. 입력 수만 주면 모델이 빼기를 하지 않아 "미입력"만 말하고
      // 얼마나 남았는지는 빠졌다(2026-12-11 측정).
      items: shownLabels.map((label) => {
        const done = rows.filter((item) => filled(item.evaluation[label])).length;
        return compact({
          label: clip(label, 30),
          by: byStudent.has(label) ? "학생" : undefined,
          filled: done,
          left: Math.max(0, rows.length - done),
          ...numberStats(rows.map((item) => item.evaluation[label])),
        });
      }),
      moreItems: moreItems > 0 ? moreItems : undefined,
    })
  );
  const partialRows = loaded.some((item) => item.partial);
  const levels = loaded.flatMap(({ row, rows }) =>
    shownLabels.flatMap((label) => {
      const found = levelsOf(rows.map((item) => ({ name: clip(item.name, 30), value: item.evaluation[label] })));
      return found ? [{ classTitle: clip(row.classTitle, 60), label: clip(label, 30), levels: found, left: rows.length - found.reduce((sum, one) => sum + one.n, 0) }] : [];
    })
  );

  // 학생 이름만 주면 그 학생이 듣는 내 수업들에서 그 학생 줄만 모은다("이번 쿼터 수업 활동" 질문).
  if (!detail && studentQuery) {
    const perCourse = loaded
      .map(({ row, rows }) => {
        const mine = rows.filter((item) => String(item.name || "").includes(studentQuery));
        if (!mine.length) return null;
        return {
          classTitle: clip(row.classTitle, 60),
          students: mine.slice(0, 3).map((item) => {
            const out = {
              name: clip(item.name, 30),
              grade: clip(item.grade, 12),
              ...splitMissing(allLabels, item.evaluation, byStudent),
            };
            if (includeText) {
              const values = {};
              for (const label of allLabels.slice(0, ITEM_LIMIT)) {
                const text = asText(item.evaluation[label]).trim();
                if (text) values[clip(label, 30)] = clip(text, TEXT_CHARS);
              }
              out.values = values;
            }
            return compact(out);
          }),
        };
      })
      .filter(Boolean);
    const fitted = fitBudget(perCourse, BUDGET);
    return {
      courses: fitted,
      totalCourses: perCourse.length,
      partial: partialCourses || partialRows || fitted.length < perCourse.length,
      courseQuery,
      reach,
      studentQuery,
      labels: allLabels,
      detail: false,
      byStudent: true,
    };
  }

  if (!detail) {
    const fitted = fitBudget(summaries, BUDGET);
    return {
      emptyCourses: empty,
      levels,
      courses: fitted,
      totalCourses: kept.length,
      partial: partialCourses || partialRows || fitted.length < summaries.length,
      courseQuery,
      reach,
      labels: allLabels,
      detail: false,
    };
  }

  const { rows, enrolled } = loaded[0];
  // 양식이 없으면 교사 수업들에서 쓰인 항목 전체를 기준으로 본다. 학생 자신의 키만 보면 빈 평가가 빈 항목 0개가 된다.
  const labelsFor = () => labels || allLabels;
  const wanted = (studentQuery ? rows.filter((row) => String(row.name || "").includes(studentQuery)) : rows)
    .map((row) => {
      const visible = labelsFor(row.evaluation);
      return { row, visible, ...splitMissing(visible, row.evaluation, byStudent) };
    });
  // 교사가 채울 빈 평가만 센다. 학생 자기평가가 비었다고 교사의 빈 평가로 세지 않는다.
  const missingCount = wanted.filter((item) => item.missing).length;
  const studentMissingCount = wanted.filter((item) => item.studentMissing).length;
  // 교사 빈 평가가 있는 학생, 학생 항목만 빈 학생, 다 찬 학생 순. 잘려도 빠진 학생이 먼저 보이게.
  const ordered = [
    ...wanted.filter((item) => item.missing),
    ...wanted.filter((item) => !item.missing && item.studentMissing),
    ...wanted.filter((item) => !item.missing && !item.studentMissing),
  ];
  const students = ordered.slice(0, STUDENT_LIMIT).map(({ row, visible, missing, studentMissing }) => {
    const out = {
      name: clip(row.name, 30),
      grade: clip(row.grade, 12),
      missing,
      studentMissing,
    };
    if (includeText) {
      const values = {};
      for (const label of visible.slice(0, ITEM_LIMIT)) {
        const text = asText(row.evaluation[label]).trim();
        if (text) values[clip(label, 30)] = clip(text, TEXT_CHARS);
      }
      out.values = values;
    }
    return compact(out);
  });
  const fitted = fitBudget(students, BUDGET - JSON.stringify(summaries).length);
  return {
    otherGrades: otherGradeStudents(wanted.map((item) => item.row)),
    courses: summaries,
    // 한 학생을 물었으면 다른 학생의 값을 붙이지 않는다.
    levels: studentQuery ? [] : levels,
    students: fitted,
    enrolled,
    matchedStudents: wanted.length,
    missingCount,
    studentMissingCount,
    partial: partialRows || wanted.length > fitted.length,
    courseQuery,
    reach,
    studentQuery,
    labels: allLabels,
    detail: true,
  };
};
