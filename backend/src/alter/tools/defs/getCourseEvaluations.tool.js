/**
 * 내가 멘토인 수업의 평가 입력 현황. 범위와 항목은 lib/courseEvaluations.js가 정한다.
 * 학생 정보가 나가므로 채팅과 본인 시간 예약에서만 쓴다. 다른 사람 글을 읽는 이벤트 예약에는 주지 않는다.
 */

import { saidOf } from "../../core/say.js";
import { readLine, readParts, shownParts } from "../../core/sayLine.js";
import { evalCoursePieces, evalLeftPieces, schoolEvalPieces } from "../lib/readParts.js";
import { z } from "zod";
import { loadBesideBlanks } from "../lib/besideBlanks.js";
import { logger } from "../../../log/logger.js";
import { defineTool } from "../defineTool.js";
import { notInEvent } from "../lib/chatOnly.js";
import { loadCourseEvaluations } from "../lib/courseEvaluations.js";
import { SCHOOL_REACH_NOTE, readsSchoolCourses } from "../lib/courseReach.js";
import { coursesReader, evaluationMentor, pickCourseInReach, schoolCoursesText } from "../lib/evaluationDraftTarget.js";
import { levelLine } from "../lib/levelCounts.js";
import { gateTeacher } from "../lib/readGate.js";
import { NOT_A_NAME } from "./getStudentRecords.tool.js";
import { count, factLine, stated, withMustSay } from "../../core/counts.js";

/**
 * 빈칸을 찾아 준 뒤 다음 걸음이 없어 사용자가 다시 물어야 했다(2026-12-11 하루 평가 2차 4번).
 * 빈 평가가 있으면 Alter가 바로 할 수 있는 일(빈 칸 초안)을 답 끝에 한 줄로 묻게 한다. 학생 한 명을 물은 경우는 뺀다.
 */
export const nextStepLine = (found = {}) =>
  !found.studentQuery && Number(found.missingCount) > 0
    ? ". 답 끝에, 빈 칸 평가 초안을 만들어 드릴지 한 줄로 물으세요(초안을 만들고, 사용자가 확인 카드를 누르면 평가 표에 저장됩니다)"
    : "";

const empty = (summary) => ({ summary, courses: [], students: [] });
/** 주어가 없는 「멘토인 수업 없음」만 받은 모델이 「제가 멘토로 맡은 수업이 없어서」라고 Alter 일처럼 답했다(2026-12-26 base62). */
const noneMentored = () => ({ ...empty("사용자가 멘토로 맡은 수업이 이번 학기에 없습니다."), display: "멘토인 수업 없음" });

/**
 * 맡은 수업이 없는 학교 관리자가 이름 없이 불렀을 때. 화면에서는 학교 수업 전체의 평가를 쓸 수 있는데 「멘토인 수업이 없다」만 받은
 * 모델이 세특 초안을 네 번 모두 거절했다(#708). 이번 말에 수업 이름이 있으면 그 이름, 없으면 고를 이름들.
 */
const schoolPick = async (ctx, { schoolId, seasonId }) => {
  const loadSchool = ctx.loadSchoolCourses || (() => coursesReader({ academyId: ctx.academyId, schoolId, seasonId })());
  const all = await loadSchool();
  if (!all.length) return { names: [] };
  const picked = await pickCourseInReach({ own: [], loadSchool: async () => all, text: ctx.userMessage ?? ctx.message ?? "" });
  return { course: picked.course?.classTitle, names: (picked.ambiguous || all).map((row) => row.classTitle) };
};

const squash = (value) => String(value || "").replace(/\s+/g, "").toLowerCase();
const wordsOf = (title) => String(title || "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
/**
 * 이름이 맞는 수업이 없을 때: 「2학년 과학, 창의융합 프로젝트」처럼 여러 수업을 한 번에 적었으면 수업마다 읽어 함께 준다. 그런 이름도
 * 없으면 내 수업 이름을 알려 준다. 「그 이름의 수업이 없다」만 받은 모델이 있는 두 수업의 세특을 못 읽는다고 답했다(vsA3).
 */
const COURSES_AT_ONCE = 4;
/** 수업 이름의 낱말이 모두 있거나, 다른 수업에는 없는 긴 낱말(「창의융합」)이 있으면 그 수업을 말한 것이다. 「2학년」처럼 수가 든 낱말만으로는 고르지 않는다. */
const LONE_WORD = 3;
const namesCourse = (said, title, all) => {
  const words = wordsOf(title);
  const lone = words.filter((word) => word.length >= LONE_WORD && !/\d/.test(word) && all.every((other) => other === title || !squash(other).includes(word)));
  return words.length > 0 && (words.every((word) => said.includes(word)) || lone.some((word) => said.includes(word)));
};
const namedTogether = async (ctx, rawArgs, load, seen) => {
  const mine = ((await load(""))?.courses || []).map((row) => row.classTitle);
  const asked = squash(rawArgs.course);
  const heard = squash(ctx.userMessage ?? ctx.message);
  const named = [asked, heard].map((said) => mine.filter((title) => squash(title) !== asked && namesCourse(said, title, mine))).find((titles) => titles.length)?.slice(0, COURSES_AT_ONCE) || [];
  if (!named.length) return { mine };
  const outs = await Promise.all(named.map((course) => evaluationsResult(ctx, { ...rawArgs, course }, seen)));
  if (outs.length === 1) return { out: outs[0] };
  return {
    out: {
      summary: outs.map((one) => one.summary).join("\n"),
      ...(outs.some((one) => one.truncated) ? { truncated: true } : {}),
      courses: outs.flatMap((one) => one.courses || []),
      students: outs.flatMap((one, at) => (one.students || []).map((row) => ({ course: named[at], ...row }))),
    },
  };
};

/** 한 수업의 남은 입력. 교사 몫과 학생 몫(by:학생)을 나눠 센다. */
const courseLeft = (course) => {
  let teacher = 0;
  let student = 0;
  for (const item of course?.items || []) {
    if (item.by === "학생") student += item.left || 0;
    else teacher += item.left || 0;
  }
  return { teacher, student };
};

/**
 * 수업마다 남은 칸 합계를 코드가 붙인다. 모델이 항목 left를 더하다 항목 하나를 빠뜨려,
 * 문장 합계(123칸)와 수업별 목록 합(99칸)이 어긋났다(2026-12-11 4차 측정). 숫자는 읽기만 하게 한다.
 */
export const withCourseTotals = (courses = []) =>
  courses.map((course) => {
    const left = courseLeft(course);
    return { ...course, teacherLeft: left.teacher, studentLeft: left.student };
  });

/** 남은 입력 합계. 남은 것이 없으면 그렇다고 말한다. */
export const leftLine = (courses = []) => {
  let teacher = 0;
  let student = 0;
  for (const course of courses) {
    const left = courseLeft(course);
    teacher += left.teacher;
    student += left.student;
  }
  if (!teacher && !student) return "남은 입력 없음. ";
  const parts = [teacher ? `교사 입력 ${teacher}개` : "", student ? `학생 입력 ${student}개` : ""].filter(Boolean);
  return `남은 입력: ${parts.join(", ")}. 수업별 수는 teacherLeft·studentLeft를 그대로 쓰세요(더하지 마세요). `;
};

/** 남은 입력 합계를 숫자로. leftLine과 같은 셈이며 답이 꼭 전해야 할 사실과 단계 문구에 쓴다. */
const leftTotals = (courses = []) =>
  courses.reduce(
    (sum, course) => {
      const left = courseLeft(course);
      return { teacher: sum.teacher + left.teacher, student: sum.student + left.student };
    },
    { teacher: 0, student: 0 }
  );

/**
 * 답이 꼭 전해야 할 남은 입력 합계. 6차에는 첫 문장에 있던 합계가 7차에는 표 아래로 밀리거나
 * 수업별 빈 항목 열과 함께 빠졌다(2026-12-11). 빠지면 core/answerFacts가 모델에게 답 안에 넣어 다시 쓰게 한다(모양은 core/counts).
 */
export const leftFacts = (courses = []) => {
  const { teacher, student } = leftTotals(courses);
  if (!teacher && !student) return [];
  const parts = [teacher ? { label: "교사 입력", n: teacher } : null, student ? { label: "학생 입력", n: student } : null].filter(Boolean);
  return [count({ what: "남은 입력", unit: "개", parts, partsOnly: true })];
};

/**
 * 한 수업 상세에서 항목별로 빈 학생을 묶는다. 학생별 목록만 주면 저가 모델이 "빈 평가가 있는 학생 16명"처럼
 * 항목을 섞어 세거나 이름 없이 수만 말했다(2026-12-11 하루 평가: 수행평가 빈칸 3명을 묻는데 이름이 빠짐).
 * 목록이 수강생 전체일 때만 "전원"이라고 쓴다. 이름은 NAME_LIMIT명까지 적고 나머지는 수로.
 */
const NAME_LIMIT = 10;
export const gapsByItem = (students = [], { enrolled = 0, complete = true } = {}) => {
  const groups = new Map();
  const add = (label, name, by) => {
    const key = `${by}:${label}`;
    if (!groups.has(key)) groups.set(key, { label, by, names: [] });
    groups.get(key).names.push(name);
  };
  for (const row of students) {
    const name = String(row?.name || "").trim();
    if (!name) continue;
    for (const label of row.missing || []) add(label, name, "교사");
    for (const label of row.studentMissing || []) add(label, name, "학생");
  }
  const lines = [];
  for (const { label, by, names } of groups.values()) {
    const whose = by === "학생" ? "(학생 입력)" : "";
    const all = complete && enrolled > 0 && names.length === enrolled;
    const shown = names.slice(0, NAME_LIMIT).join(", ");
    const rest = names.length > NAME_LIMIT ? ` 외 ${names.length - NAME_LIMIT}명` : "";
    lines.push(`${label}${whose} ${names.length}명${all ? "(전원)" : ""}: ${shown}${rest}`);
  }
  return lines;
};

/**
 * 학생 목록이 수강 명부라는 것과 학년이 다른 수강생을 적는다(#811). 학년 명단으로 수강 여부를 다시 맞추면
 * 다른 학년 수강생을 "수강생 아님"으로 적었다.
 */
export const rosterLine = (otherGrades) => {
  const base = ". 이 학생들은 이 수업 수강 명부 그대로라 모두 수강생입니다(학년 명단으로 수강 여부를 다시 맞추지 마세요)";
  if (!otherGrades?.count) return base;
  const names = otherGrades.students.map((one) => `${one.name}(${one.grade})`).join(", ");
  const rest = otherGrades.count > otherGrades.students.length ? ` 외 ${otherGrades.count - otherGrades.students.length}명` : "";
  return `${base}. 가장 많은 학년: ${otherGrades.main}. 학년이 다른 수강생 ${otherGrades.count}명: ${names}${rest}`;
};

// 수강 명단·학년을 묻는 말. 이때만 학년이 다른 수강생을 답이 꼭 말할 사실로 낸다.
const ROSTER_ASK_RE = /수강생|수강\s*여부|명단|명부|학년이?\s*(?:다른|달라|섞)/;

/**
 * 수강 명단을 물은 턴에 학년이 다른 수강생을 답이 빠뜨리지 않게 하는 사실(core/counts).
 * 요약(rosterLine)에만 적었더니 답 표가 「현재 수강생: 예」만 적고 학년 차이는 빼먹었다(#811 재검증).
 * 수강 명단과 상관없는 평가 질문에는 내지 않는다(답 끝에 관계없는 줄이 붙지 않게).
 */
export const otherGradesFact = (otherGrades, message) => {
  if (!otherGrades?.count || !ROSTER_ASK_RE.test(String(message || ""))) return null;
  const names = otherGrades.students.map((one) => `${one.name}(${one.grade})`).join(", ");
  const rest = otherGrades.count > otherGrades.students.length ? ` 외 ${otherGrades.count - otherGrades.students.length}명` : "";
  return stated("학년이 다른 수강생", `${names}${rest}`);
};

const cell = (value) => String(value ?? "").replace(/\|/g, "/").replace(/\s+/g, " ").trim();

/**
 * 수업별 남은 입력 표(마크다운). 모델이 열을 고르게 두면 실행마다 학생 열이 빠지거나 단위가 바뀌었다
 * (2026-12-11 8차: 7차의 교사·학생 두 열 표가 교사만 있는 목록으로). 표는 코드가 만들고 모델은 옮긴다.
 * 학생 입력이 하나도 없으면 학생 열을 두지 않는다.
 */
export const leftTable = (courses = []) => {
  const rows = withCourseTotals(courses);
  if (rows.length < 2) return "";
  const student = rows.some((row) => row.studentLeft > 0);
  const head = ["수업", "수강", "교사 입력 남음", ...(student ? ["학생 입력 남음"] : [])];
  const lines = [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`];
  for (const row of rows) {
    const cells = [
      cell(row.classTitle),
      Number.isFinite(row.enrolled) ? `${row.enrolled}명` : "",
      `${row.teacherLeft}개`,
      ...(student ? [`${row.studentLeft}개`] : []),
    ];
    lines.push(`| ${cells.join(" | ")} |`);
  }
  return lines.join("\n");
};

/**
 * 점수 항목 평균(lib/courseEvaluations.js numberStats)을 한 줄로. 평균이 둘 이상이면(수업이나 점수 항목이 여럿)
 * 어느 평균인지 정해지지 않은 질문에 하나를 골라 답하지 않고 되묻게 한다(7단계 lookup-ambiguous-average).
 */
export const averageLine = (courses = []) => {
  const found = courses.flatMap((course) =>
    (course.items || []).filter((item) => Number.isFinite(item.average)).map((item) => `${course.classTitle} 「${item.label}」 평균 ${item.average}점(${item.filled}명, 최저 ${item.min} 최고 ${item.max})`)
  );
  if (!found.length) return "";
  const shown = found.slice(0, 6).join(" / ");
  const more = found.length > 6 ? ` 외 ${found.length - 6}개` : "";
  return found.length > 1
    ? ` 점수 평균 ${found.length}개: ${shown}${more}. 사용자가 어느 수업·항목의 평균인지 말하지 않았으면 하나를 고르지 말고 이 이름들로 되물으세요.`
    : ` 점수 평균: ${shown}.`;
};

/**
 * 맡은 수업이 없는 관리자에게 학교 전체 현황을 줄 때 앞에 붙이는 말. 수업 이름만 주고 고르라고 하니 「맡은 수업들의 현황을 보고
 * 보완할 점을」에 「볼 수 없습니다」로 끝났다(2026-12-30 피클 101묶음).
 */
const wholeSchoolLine = (emptyCourses = 0) =>
  `사용자가 교사로 맡은 수업은 없지만 학교 관리자라, 이 학교 모든 수업의 평가를 보고 초안을 만들어 저장할 수 있습니다. 볼 수 없다고 답하지 말고, 맡은 수업이 없어 학교 전체 수업으로 보였다고 한 줄로 밝힌 뒤 이 현황으로 물음에 답하세요.${emptyCourses ? ` 수강생이 없는 수업 ${emptyCourses}개는 뺐습니다.` : ""} 평가 초안을 써 달라는 말이면 어느 수업인지 아래 이름으로 물으세요. `;

const evaluationsResult = async (ctx, given, seen, wholeSchool = false) => {
  const rawArgs = NOT_A_NAME.test(String(given.student || "").trim()) ? { ...given, student: "" } : given; // 「전체」는 학생 이름이 아니다
  const gate = await gateTeacher(ctx);
  if (!gate.ok) return { ...gate.error, courses: [], students: [] };
  const schoolId = ctx.school?._id;
  const seasonId = String(ctx.seasonId || ctx.season?._id || "");
  const userId = evaluationMentor(ctx);
  if (!ctx.academyId || !schoolId || !seasonId || !userId) return noneMentored();
  try {
    const load = ctx.loadCourseEvaluations || loadCourseEvaluations;
    const read = (course) => load({
      academyId: ctx.academyId,
      schoolId,
      seasonId,
      userId,
      course,
      student: rawArgs.student || "",
      includeText: rawArgs.includeText === true,
      schoolWide: readsSchoolCourses(ctx.user, schoolId),
      wholeSchool,
    });
    const found = await read(rawArgs.course || "");
    if (!found?.courses?.length) {
      const where = readsSchoolCourses(ctx.user, schoolId) ? "내 수업과 이 학교 전체 수업 모두에" : "내가 교사인 수업에";
      if (!found?.courseQuery) {
        if (wholeSchool) return rawArgs.student ? empty("그 이름의 수강생이 이 학교 이번 학기 수업에 없습니다.") : null;
        const pick = readsSchoolCourses(ctx.user, schoolId) ? await schoolPick(ctx, { schoolId, seasonId }) : { names: [] };
        if (pick.course && !rawArgs.student) return evaluationsResult(ctx, { ...rawArgs, course: pick.course }, seen);
        const whole = pick.names.length ? await evaluationsResult(ctx, rawArgs, seen, true) : null;
        if (whole) return whole;
        return pick.names.length ? { ...empty(schoolCoursesText(pick.names)), display: "멘토인 수업 없음" } : noneMentored();
      }
      const { out, mine = [] } = await namedTogether(ctx, rawArgs, read, seen);
      if (out) return out;
      const none = empty(readLine(`그 이름의 수업이 ${where} 없습니다.`, readsSchoolCourses(ctx.user, schoolId) ? "read.evalNoCourseSchool" : "read.evalNoCourse"));
      return mine.length ? { ...none, display: none.summary, summary: `「${String(rawArgs.course).slice(0, 80)}」: ${none.summary} myCourses의 이름 하나를 그대로 넣어 다시 읽으세요.`, myCourses: mine } : none;
    }
    seen.reach = found.reach;
    seen.wholeSchool = wholeSchool;
    seen.emptyCourses = found.emptyCourses;
    const cut = found.partial === true ? { truncated: true } : {};
    if (found.byStudent) {
      const line = readLine(`「${found.studentQuery}」 학생이 듣는 ${wholeSchool ? "학교" : "내 멘토"} 수업 ${found.courses.length}개의 평가 현황`, wholeSchool ? "read.evalByStudentSchool" : "read.evalByStudent", { student: found.studentQuery, n: found.courses.length });
      return {
        summary: line,
        display: line,
        ...cut,
        courses: withCourseTotals(found.courses),
      };
    }
    if (!found.detail) {
      const whose = wholeSchool ? "학교 수업" : "멘토 수업";
      const shown =
        found.courses.length < (found.totalCourses || 0)
          ? `${whose} ${found.totalCourses}개 중 ${found.courses.length}개`
          : `${whose} ${found.courses.length}개${found.partial ? "(이상)" : ""}`;
      const ignored = rawArgs.student || rawArgs.includeText ? " 학생 이름과 평가 글은 수업을 하나로 정해야 봅니다." : "";
      const facts = leftFacts(found.courses);
      const table = leftTable(found.courses);
      return {
        summary: `${shown}. ${leftLine(found.courses)}${table ? "수업별로 보일 때는 table을 그대로 옮기세요. " : ""}수업을 하나 고르면 학생별로 봅니다.${ignored}${averageLine(found.courses)}${levelLine(found.levels)}`,
        ...(table ? { table } : {}),
        // 단계 문구는 사람 말로(“멘토 수업”은 Altsis 안쪽 말이라 화면에서 “내 수업”으로).
        display: facts[0] ? shownParts([`내 수업 ${found.courses.length}개`, factLine(facts[0])].join(" · "), evalLeftPieces(found.courses.length, leftTotals(found.courses))) : readLine([`내 수업 ${found.courses.length}개`, "남은 입력 없음"].join(" · "), "read.evalNone", { n: found.courses.length }),
        ...withMustSay(facts),
        ...cut,
        courses: withCourseTotals(found.courses),
      };
    }
    if (found.studentQuery && !found.matchedStudents) {
      return { ...empty("그 이름의 수강생이 없습니다."), courses: found.courses };
    }
    // 평가 글을 읽었음을 남긴다. 지난 수업 활동을 바탕으로 쓰는 문서가 기록을 먼저 읽었는지 본다(classRecordGuard).
    if (rawArgs.includeText === true && ctx.turnFacts) ctx.turnFacts.courseTextRead = true;
    const who = found.studentQuery
      ? `수강생 ${found.enrolled}명 중 이름이 맞는 학생 ${found.matchedStudents}명`
      : `수강생 ${found.enrolled}명`;
    const readCount = found.courses[0].counted;
    const listed = readCount
      ? `(앞 ${readCount}명만 셈)`
      : found.students.length < found.matchedStudents
        ? `(목록은 ${found.students.length}명만)`
        : "";
    const complete = !readCount && found.students.length >= found.matchedStudents;
    const items = gapsByItem(found.students, { enrolled: found.studentQuery ? 0 : found.enrolled, complete });
    const roster = rosterLine(found.otherGrades);
    const gradeFact = otherGradesFact(found.otherGrades, ctx.userMessage ?? ctx.message);
    const beside = found.studentQuery ? [] : await (ctx.loadBesideBlanks || loadBesideBlanks)({ academyId: ctx.academyId, schoolId, seasonId, userId, schoolWide: readsSchoolCourses(ctx.user, schoolId), found }).catch(() => []);
    const courseHead = `${found.courses[0].classTitle}: ${who}, 빈 평가가 있는 학생 ${found.missingCount}명${found.studentMissingCount ? `, 학생이 쓰는 항목이 빈 학생 ${found.studentMissingCount}명` : ""}${listed}`;
    return {
      summary: readParts(`${courseHead}${
        items.length
          ? `. 항목별 빈 학생 — ${items.join(" / ")}. 어떤 항목을 물었으면 그 항목의 학생 이름을 그대로 말하세요`
          : ""
      }${roster}${averageLine(found.courses)}${levelLine(found.levels, { names: true })}${nextStepLine(found)}`, courseHead, evalCoursePieces({ course: found.courses[0].classTitle, n: found.enrolled, missing: found.missingCount, matched: found.studentQuery ? found.matchedStudents : null, studentMissing: found.studentMissingCount, counted: readCount, listed: listed && !readCount ? found.students.length : 0 })),
      ...withMustSay([gradeFact]),
      ...cut,
      courses: found.courses,
      students: found.students,
      ...(beside.length ? { beside } : {}),
    };
  } catch (err) {
    logger.error(`alter get_course_evaluations: ${err.message}`);
    return { ...empty("평가 현황을 불러오지 못했습니다."), error: "평가 현황을 불러오지 못했습니다." };
  }
};

export default defineTool({
  name: "get_course_evaluations", mcp: "off", studentData: true,
  label: "평가 현황",
  description:
    "내가 멘토인 수업의 평가 입력 현황(입력 수·평균·등급별 수, 학생별 빈 항목). 수업이 하나로 정해지고 includeText면 평가 글 일부. 이번 학기만.",
  input: z
    .object({
      course: z.string().max(80).optional().describe("수업 이름 일부"),
      student: z.string().max(30).optional().describe("학생 이름 일부"),
      includeText: z.boolean().optional().describe("평가 글이 필요할 때만 true"),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  // 채팅과 시간 예약에서 쓴다. 다른 사람의 글을 읽는 이벤트 예약에서는 뺀다.
  include: notInEvent,
  untrustedOutput: true,
  promptHints: [
    "평가 입력 현황·빈 평가는 get_course_evaluations입니다. 평가 글은 사용자가 내용을 물을 때나 지난 수업 활동을 바탕으로 수업 자료를 쓸 때만 includeText로 보세요. 수업 자료에는 학생 이름을 넣지 않습니다.",
    "by:학생 항목과 studentMissing은 학생 입력이니 교사 빈 평가(missing)와 따로 보이세요.",
    "한 학생의 수업 활동·수업 평가를 물으면 course 없이 student만 넣어 그 학생이 듣는 내 수업들을 한 번에 보세요(내용까지 필요하면 includeText).",
  ],
  async handler(ctx, rawArgs = {}) {
    const seen = {};
    const out = await evaluationsResult(ctx, rawArgs, seen);
    // 학교 관리자가 맡지 않은 수업을 이름으로 찾았으면(#1179) 결과가 그 사실을 먼저 말한다.
    if (seen.reach !== "school") return out;
    const said = saidOf(out.display); // 「내 수업」 줄의 종류를 「학교 수업」 줄의 종류로
    const lead = seen.wholeSchool ? wholeSchoolLine(seen.emptyCourses) : `${SCHOOL_REACH_NOTE} `;
    if (said?.key === "read.evalByStudentSchool") return { ...out, summary: `${lead}${out.summary}` };
    return { ...out, summary: `${lead}${out.summary}`, ...(out.display ? { display: said?.key === "read.evalNone" ? readLine(String(out.display).replace("내 수업", "학교 수업"), "read.evalSchoolNone", said.params) : said?.parts ? shownParts(String(out.display).replace("내 수업", "학교 수업"), schoolEvalPieces(said.parts)) : String(out.display).replace("내 수업", "학교 수업") } : {}) };
  },
});
