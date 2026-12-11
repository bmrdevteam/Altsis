/**
 * 하루·한 주 정리. 일정·할 일·평가 빈칸·다가오는 일을 한 번에 읽고, 날짜와 차례와 연결은 코드가 정한다.
 *
 * 2026-12-11 하루 평가(브리핑 2문항): 모델이 get_my_calendar와 get_my_todos를 따로 불러 이었더니
 * ① 다른 선생님 수업의 확인 대기를 '오늘 챙길 일'로 나열하고 ② 다음 주 기말고사와 남은 평가 빈칸을 잇지 못하고
 * ③ 조언이 없고 ④ 여러 날 시험의 가운데 날을 빠뜨렸다. 이음과 날짜는 저가 모델에게 맡기지 않는다.
 */

import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { getSchoolTodosForUser } from "../../../services/schoolTodos.js";
import { getCourseTodosForUser } from "../../../services/schoolCourseTodos.js";
import { defineTool } from "../defineTool.js";
import { clip } from "../lib/compact.js";
import { notInEvent } from "../lib/chatOnly.js";
import { loadCourseEvaluations } from "../lib/courseEvaluations.js";
import { gateTeacher } from "../lib/readGate.js";
import { studentOf } from "../lib/sharedAppointment.js";
import { listPersonalCalendarEvents } from "../lib/personalCalendar.js";
import { listSchoolCalendarEvents } from "../lib/schoolCalendar.js";
import { DATE_RE, seoulDateTime, seoulParts, seoulStamp } from "../lib/wallTime.js";
import { addDays, agendaByDay, byDayLines, dayLabel, eventSpan, spanLabel } from "../lib/dayAgenda.js";
import {
  orderSchoolTodos,
  todoLines,
  partitionCourseTodos,
  projectCourseTodo,
  waitingLine,
} from "../lib/todoProjection.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const AHEAD_DAYS = 7;
const AHEAD_LIMIT = 6;
const CLASS_SOURCES = new Set(["enrollment", "syllabus"]);
const EXAM_RE = /시험|고사|평가회|수행\s*평가/;
const MEETING_RE = /상담|면담/;

const project = (kind) => (event) => ({
  kind: kind === "school" ? "school" : CLASS_SOURCES.has(event?.sourceType) ? "class" : "personal",
  title: clip(event?.title, 80),
  start: seoulStamp(event?.start, event?.isAllDay === true),
  end: seoulStamp(event?.end, event?.isAllDay === true),
  allDay: event?.isAllDay === true,
  sortKey: new Date(event?.start).getTime(),
});

/** 같은 제목·같은 시작의 겹친 일정(개인 캘린더로 복사된 학교 일정 등)은 하나만 둔다. */
const dedupe = (items) => {
  const seen = new Set();
  return items.filter((item) => {
    const key = `${item.title}|${item.start}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/**
 * 평가 입력이 남은 내 수업을 한 줄씩: "2학년 과학(16명): 세특 16명, 수행평가 3명 비어 있음".
 * 학생 이름은 넣지 않는다(이름은 get_course_evaluations로 수업을 하나 골라 본다).
 */
export const evaluationGapLines = (courses = []) =>
  (courses || [])
    .map((course) => {
      const enrolled = Number(course?.enrolled);
      const teacherItems = (course?.items || []).filter((item) => item?.by !== "학생" && Number(item?.left) > 0);
      // 빠진 학생이 몇 명뿐인 항목이 '놓친 일'이고, 전원이 빈 항목은 아직 시작 전이다. 놓친 일을 앞에 둔다.
      const missed = teacherItems.filter((item) => !(enrolled > 0 && Number(item.left) >= enrolled));
      const fresh = teacherItems.filter((item) => enrolled > 0 && Number(item.left) >= enrolled);
      if (!teacherItems.length) return null;
      const parts = [
        ...missed.map((item) => `${item.label} ${item.left}명`),
        ...fresh.map((item) => `${item.label} ${item.left}명`),
      ];
      const size = Number.isFinite(enrolled) ? `(${enrolled}명)` : "";
      const tail = fresh.length && missed.length ? ` 비어 있음(${fresh.map((item) => item.label).join(", ")}은 아직 아무도 안 씀)` : " 비어 있음";
      return { line: `${course.classTitle}${size}: ${parts.join(", ")}${tail}`, missed: missed.length };
    })
    .filter(Boolean)
    .sort((a, b) => (b.missed > 0) - (a.missed > 0))
    .map(({ line }) => line);

/** 수업 전원이 빈 평가 항목(아직 시작 전): "2학년 과학 세부 능력 및 특기 사항" 꼴의 집합. */
export const notStartedLabels = (courses = []) => {
  const out = new Set();
  for (const course of courses || []) {
    const enrolled = Number(course?.enrolled);
    if (!(enrolled > 0)) continue;
    for (const item of course?.items || []) {
      if (item?.by !== "학생" && Number(item?.left) >= enrolled) out.add(`${course.classTitle} ${item.label}`);
    }
  }
  return out;
};

/**
 * 코드가 찾은 이음: 상담 학생의 빈칸, 가까운 제출 마감, 시험과 남은 평가 빈칸, 시험 기간에 잡힌 수업, 상담 준비.
 * 작고 날짜가 정해진 일부터 놓는다. 첫 줄이 답의 '먼저 할 한 가지'(firstStep)가 된다.
 * 모델에게 고르라고 하면 저가 모델은 빈칸이 가장 많은 수업 같은 일반론을 골랐다(2026-12-12 하루 평가 1·2번).
 * @param {{ events: object[], gapLines: string[], dueLines: string[], meetingNote?: string }} input
 */
export const dayLinks = ({ events = [], gapLines = [], dueLines = [], meetingNote = "" }) => {
  const links = [];
  const meeting = events.find((item) => MEETING_RE.test(item?.title || ""));
  const meetingLine = meeting
    ? `「${meeting.title}」(${spanLabel(meeting)}) 전에 ${meetingNote || "관련 학생 기록을 미리 볼 수 있음"}`
    : "";
  // 상담 학생에게 빈칸이 있으면 상담 전에 끝낼 수 있는 가장 구체적인 일이다.
  if (meetingLine && /빈칸:/.test(meetingNote)) links.push(meetingLine);
  if (dueLines.length) links.push(`곧 마감: ${dueLines[0]}`);
  const exam = events.find((item) => EXAM_RE.test(item?.title || "") && item?.kind !== "class");
  if (exam && gapLines.length) {
    const first = gapLines[0].replace(/ 비어 있음.*$/, "");
    const more = gapLines.length > 1 ? ` (다른 수업 ${gapLines.length - 1}개도 남음)` : "";
    links.push(`「${exam.title}」(${spanLabel(exam)}) 전에 평가 빈칸이 남아 있음: ${first}${more}`);
  }
  const during = exam ? examClasses(events, exam) : [];
  if (during.length) {
    links.push(
      `「${exam.title}」 기간에 잡힌 내 수업 ${during.length}회(${during.slice(0, 3).join(", ")}${
        during.length > 3 ? " 외" : ""
      }): 시험 시간표에 맞춰 그대로 하는지 확인 필요`
    );
  }
  if (meetingLine && !/빈칸:/.test(meetingNote)) links.push(meetingLine);
  return links.slice(0, 4);
};

/** 여러 날 시험 기간에 걸린 내 수업: ["12월 16일(수) 2학년 과학", …]. */
export const examClasses = (events = [], exam) => {
  const span = eventSpan(exam);
  if (!span) return [];
  return events
    .filter((item) => item?.kind === "class")
    .map((item) => ({ item, at: eventSpan(item) }))
    .filter(({ at }) => at && at.from >= span.from && at.from <= span.to)
    .map(({ item, at }) => `${dayLabel(at.from)} ${item.title}`);
};

/**
 * 상담 학생의 내 수업 평가 빈칸 한 줄. loadCourseEvaluations({ student }) 결과의 두 모양(여러 수업·한 수업)을 다 읽는다.
 * "홍길동03 학생 평가 빈칸: 2학년 과학 수행평가" / 빈칸이 없으면 "홍길동03 학생 평가는 다 채워져 있음" / 못 찾으면 "".
 */
export const studentGapNote = (name, found, notStarted = new Set()) => {
  if (!name || !found) return "";
  const gaps = [];
  let seen = false;
  let skipped = 0;
  const take = (classTitle, student) => {
    if (!student || !String(student.name || "").includes(name)) return;
    seen = true;
    for (const label of student.missing || []) {
      // 반 전원이 아직 안 쓴 항목은 이 학생만의 빈칸이 아니다(상담 전에 챙길 일이 아님).
      if (notStarted.has(`${classTitle} ${label}`)) skipped += 1;
      else gaps.push(`${classTitle} ${label}`);
    }
  };
  if (found.detail) {
    const title = found.courses?.[0]?.classTitle || "";
    for (const student of found.students || []) take(title, student);
  } else {
    for (const course of found.courses || []) for (const student of course.students || []) take(course.classTitle, student);
  }
  if (!seen) return "";
  if (gaps.length) return `${name} 학생 평가 빈칸: ${gaps.slice(0, 4).join(", ")}`;
  return skipped ? `${name} 학생만 빠진 평가는 없음(반 전체가 아직 안 쓴 항목만 남음)` : `${name} 학생 평가는 다 채워져 있음`;
};

/** 오늘 수업이 없을 때 다음 수업 있는 날 한 줄("12월 14일(월): …"). 없으면 "". */
export const nextSchoolDayLine = (events = [], after) => {
  const next = events
    .filter((item) => item?.kind === "class")
    .map((item) => ({ item, span: eventSpan(item) }))
    .filter(({ span }) => span && span.from > after)
    .sort((a, b) => (a.span.from < b.span.from ? -1 : 1))[0];
  if (!next) return "";
  const day = next.span.from;
  const sameDay = events.filter((item) => {
    const span = eventSpan(item);
    return span && span.from <= day && span.to >= day;
  });
  return byDayLines(agendaByDay(sameDay, day, day));
};

/** 보드 미제출 할 일 중 기간 안에 마감이 있는 것: "「양식」 12월 15일(화)". */
const dueSoon = (boardItems, from, until) =>
  (boardItems || [])
    .filter((item) => item?.kind === "unsubmitted" && item?.closeAt)
    .map((item) => ({ item, day: seoulParts(new Date(item.closeAt)).date }))
    .filter(({ day }) => day >= from && day <= until)
    .map(({ item, day }) => `「${clip(item.formTitle || item.boardTitle, 60)}」 ${dayLabel(day)}`);

const input = z
  .object({
    date: z.string().regex(DATE_RE).optional().describe("첫날 YYYY-MM-DD(한국 시간). 없으면 오늘"),
    days: z.number().int().min(1).max(7).optional().describe("며칠을 볼지. 하루면 1, 한 주면 7"),
  })
  .strict();

export default defineTool({
  name: "get_my_day",
  label: "하루 정리",
  description:
    "하루·한 주 정리용. 내 일정(날짜별), 내가 할 일(차례), 평가 빈칸, 다가오는 일(이후 7일), 그 사이의 이음을 한 번에 읽습니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  include: notInEvent,
  promptHints: [
    "오늘·내일·이번 주·다음 주를 정리해 달라면 get_my_day 하나로 보세요(일정·할 일을 따로 부르지 않음). 한 주는 그 주 월요일을 date로, days 7.",
    "get_my_day 답 순서: 일정(schedule 날짜·제목 그대로) → 챙길 것(checklist 줄 그대로) → 다가오는 일(ahead) → firstStep을 먼저 하라고 권하는 한 줄. waiting은 내 할 일로 세지 마세요.",
  ],
  async handler(ctx, rawArgs = {}) {
    const gate = await gateTeacher(ctx);
    if (!gate.ok) return { ...gate.error };
    if (!ctx.academyId || !ctx.user?._id || !ctx.school) {
      return { summary: "사용자 정보가 없습니다.", error: "사용자 정보가 없습니다." };
    }
    const today = seoulParts(ctx.now ? new Date(ctx.now) : new Date()).date;
    const from = rawArgs.date && seoulDateTime(rawArgs.date, "00:00") ? rawArgs.date : today;
    const days = Number.isInteger(rawArgs.days) ? Math.min(7, Math.max(1, rawArgs.days)) : 1;
    const to = addDays(from, days - 1);
    const until = addDays(to, AHEAD_DAYS);
    const rangeStart = seoulDateTime(from, "00:00");
    const rangeEnd = new Date(seoulDateTime(until, "00:00").getTime() + DAY_MS - 1);
    const seasonId = String(ctx.seasonId || ctx.season?._id || "");
    const loadPersonal = ctx.listPersonalEvents || listPersonalCalendarEvents;
    const loadSchool = ctx.listSchoolEvents || listSchoolCalendarEvents;
    const loadSchoolTodos = ctx.deps?.getSchoolTodosForUser || getSchoolTodosForUser;
    const loadCourseTodos = ctx.deps?.getCourseTodosForUser || getCourseTodosForUser;
    const loadEvals = ctx.loadCourseEvaluations || loadCourseEvaluations;
    try {
      const [personal, school, schoolTodos, courseTodos] = await Promise.all([
        loadPersonal(ctx.academyId, ctx.user._id, rangeStart, rangeEnd),
        loadSchool(ctx.academyId, ctx.school._id, rangeStart, rangeEnd),
        loadSchoolTodos(ctx.academyId, ctx.school, ctx.user, seasonId || null),
        loadCourseTodos(ctx.academyId, ctx.school, ctx.user, seasonId || null),
      ]);
      const events = dedupe(
        [...(personal || []).map(project("personal")), ...(school || []).map(project("school"))].sort(
          (a, b) => (a.sortKey || 0) - (b.sortKey || 0)
        )
      ).map(({ sortKey, ...rest }) => rest);
      const inRange = events.filter((item) => {
        const span = eventSpan(item);
        return span && span.from <= to && span.to >= from;
      });
      const ahead = events.filter((item) => {
        const span = eventSpan(item);
        return span && span.from > to && item.kind !== "class";
      });
      const schedule = byDayLines(agendaByDay(inRange, from, to));

      const orderedBoard = orderSchoolTodos(schoolTodos?.items || []);
      const courseItems = partitionCourseTodos(courseTodos?.items || []).todos.map(projectCourseTodo);
      const lines = todoLines(orderedBoard, courseItems, ctx.now ? new Date(ctx.now) : new Date());
      const mine = lines.length ? lines.map((line, i) => `${i + 1}. ${line}`).join("\n") : "내가 할 일 없음";
      const mineCount = lines.length;
      const waiting = waitingLine(orderedBoard, courseItems);

      // 평가 입력이 필요한 수업이 할 일에 있을 때만 평가 현황을 읽는다.
      const needsEval = courseItems.some((item) => item?.kind === "evaluation" && item?.evalStatus === "평가 입력 필요");
      let gapLines = [];
      let notStarted = new Set();
      if (needsEval && seasonId) {
        const found = await loadEvals({
          academyId: ctx.academyId,
          schoolId: ctx.school._id,
          seasonId,
          userId: ctx.user._id,
        });
        gapLines = evaluationGapLines(found?.courses || []);
        notStarted = notStartedLabels(found?.courses || []);
      }
      const dueLines = dueSoon(schoolTodos?.items || [], from, until);
      const aheadLines = ahead.slice(0, AHEAD_LIMIT).map((item) => `${spanLabel(item)} ${item.title}${item.kind === "school" ? "(학교)" : ""}`);
      // 상담 제목에 학생 이름이 있으면 그 학생의 내 수업 평가 빈칸을 읽어 '상담 전 준비'에 잇는다.
      const meetingEvent = [...inRange, ...ahead].find((item) => MEETING_RE.test(item?.title || ""));
      const meetingStudent = meetingEvent ? studentOf(meetingEvent.title) : "";
      let meetingNote = "";
      if (meetingStudent && seasonId) {
        const found = await loadEvals({
          academyId: ctx.academyId,
          schoolId: ctx.school._id,
          seasonId,
          userId: ctx.user._id,
          student: meetingStudent,
        }).catch(() => null);
        meetingNote = studentGapNote(meetingStudent, found, notStarted);
      }
      const links = dayLinks({ events: [...inRange, ...ahead], gapLines, dueLines, meetingNote });

      // 답의 '챙길 것'은 코드가 고른 줄을 그대로 쓴다. 모델에게 mine·links·평가 빈칸을 섞어 쓰라고 하면
      // 저가 모델은 할 일 목록(수업 이름만 있는 줄)을 옮기고 이음을 버렸다(2026-12-12 하루 평가 2번).
      const checklist = [...links];
      if (!checklist.length) checklist.push(...lines.slice(0, 4));
      if (waiting) checklist.push(waiting);

      const period = days === 1 ? `${from === today ? "오늘 " : ""}${dayLabel(from)}` : `${dayLabel(from)}~${dayLabel(to)}`;
      const classes = inRange.filter((item) => item.kind === "class").length;
      // 하루만 볼 때 그날 수업이 없으면(주말·휴일) 다음 수업 있는 날을 같이 준다. "오늘 없음"만으로는 다음 준비를 못 한다.
      const nextSchoolDay = days === 1 && !classes ? nextSchoolDayLine(events, to) : "";
      const head = `${period}: 수업 ${classes}개, 일정 ${inRange.length - classes}건. 내가 할 일 ${mineCount}가지${
        aheadLines.length ? `, 이후 7일 다가오는 일 ${aheadLines.length}건` : ""
      }`;
      // 답이 꼭 옮길 사실은 시험 날짜 하나다. links(시험 전 평가 빈칸 등)는 '먼저 할 한 가지'의 근거라
      // 사실로 붙이면 답이 같은 내용을 다른 말로 이미 했어도 숫자 모양이 달라 끝에 되풀이됐다(2026-12-11 하루 평가 2차 1·2번).
      const facts =
        aheadLines.length && EXAM_RE.test(aheadLines.join(" "))
          ? [`다가오는 일: ${aheadLines.find((line) => EXAM_RE.test(line))}`]
          : [];
      return {
        summary: `${head}. 답은 일정(schedule) → 챙길 것(checklist) → 다가오는 일(ahead) 순서로 짧게. 날짜·차례·일정 제목(괄호 안 이름까지)은 그대로 옮기고, 챙길 것은 checklist 줄을 하나씩 그대로 쓰세요.${
          links.length ? " 마지막 한 줄은 firstStep을 먼저 하라고 권하는 말로(왜인지 한 마디)." : ""
        }${
          nextSchoolDay ? " 이날 수업이 없으니 nextSchoolDay(다음 수업 있는 날)도 한 줄로 말하세요." : ""
        }`,
        display: head,
        schedule,
        ...(nextSchoolDay ? { nextSchoolDay } : {}),
        ...(checklist.length ? { checklist } : {}),
        mine,
        ...(waiting ? { waiting } : {}),
        ...(gapLines.length ? { evaluationGaps: gapLines } : {}),
        ...(aheadLines.length ? { ahead: aheadLines } : {}),
        ...(links.length ? { firstStep: links[0], links } : {}),
        ...(facts.length ? { answerFacts: facts } : {}),
      };
    } catch (err) {
      logger.error(`alter get_my_day: ${err.message}`);
      return { summary: "하루 정리를 불러오지 못했습니다.", error: "하루 정리를 불러오지 못했습니다." };
    }
  },
});
