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
import { evaluationGapLines, notStartedLabels, studentGapNote } from "../lib/evaluationGaps.js";
import { gateTeacher } from "../lib/readGate.js";
import { particle } from "../../core/particle.js";
import { studentOf } from "../lib/sharedAppointment.js";
import { listPersonalCalendarEvents } from "../lib/personalCalendar.js";
import { listSchoolCalendarEvents } from "../lib/schoolCalendar.js";
import { DATE_RE, seoulDateTime, seoulParts, seoulStamp } from "../lib/wallTime.js";
import { addDays, agendaByDay, byDayLines, dayLabel, eventSpan, spanLabel } from "../lib/dayAgenda.js";
import { dayLinks, examClasses, nextSchoolDayLine, urgentClosing } from "../lib/dayLinks.js";
import { busiestDay, dayLoads, findClashes, freeBlocks, freeLine } from "../lib/dayModel.js";
import { chatLines, closingLines, loadDayExtras, loadWorkday, noticeLines, reminderLines } from "../lib/daySources.js";
import {
  orderSchoolTodos,
  todoLines,
  partitionCourseTodos,
  projectCourseTodo,
  waitingLine,
} from "../lib/todoProjection.js";

// 예전 자리에서 가져다 쓰던 곳(시험)을 위해 그대로 내보낸다.
export { dayLinks, evaluationGapLines, examClasses, nextSchoolDayLine, notStartedLabels, studentGapNote };

/**
 * 하루 정리가 돌려주는 부분. 평가 틀(eval/pillars/dayAdviceCapabilities.js)이 이 목록으로 "닿는 일"을 센다.
 * 새 원천을 붙이면 여기에 이름을 더하고, 시험이 그 이름의 값이 실제로 나오는지 본다.
 */
export const DAY_SECTIONS = Object.freeze([
  "schedule", // 날짜별 일정(수업·학교·개인)
  "mine", // 내가 할 일(결재·채점·제출·평가 입력) 차례
  "waiting", // 남을 기다리는 것
  "evaluationGaps", // 평가 빈칸
  "ahead", // 이후 7일 다가오는 일
  "reminders", // 끝내지 않은 리마인더(지난 것 포함)
  "inbox", // 안 읽은 1:1·단체 메시지, 확인 안 한 알림
  "closing", // 내가 받는 활동의 가까운 마감과 안 낸 사람 수
  "clashes", // 시간이 겹치는 일정
  "freeTime", // 빈 시간(시간표 양식 기준)
  "busiest", // 한 주에서 가장 바쁜 날
  "links", // 챙길 것(코드가 고른 차례)
  "firstStep", // 먼저 할 한 가지
  "classPrep", // 오늘부터 7일 안의 내 수업(준비할 수업, 수업별 횟수)
]);

const DAY_MS = 24 * 60 * 60 * 1000;
const AHEAD_DAYS = 7;
const AHEAD_LIMIT = 6;
const CLASS_SOURCES = new Set(["enrollment", "syllabus"]);
const EXAM_RE = /시험|고사|평가회|수행\s*평가/;
const MEETING_RE = /상담|면담/;
const UNREAD_LABEL = { reminders: "리마인더", chats: "메시지", notices: "알림", closing: "활동 마감" };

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

/** YYYY-MM-DD의 요일(0=일). 날짜만 셈하므로 시간대와 상관없다. */
const weekdayOf = (date) => {
  const [y, m, d] = String(date).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};
const PREP_RE = /(준비|대비|챙길|챙겨|계획|미리)/;
// 수업 준비를 말하는 턴. "요즘 수업 준비가 너무 밀려"에 하루 정리가 평가 빈칸만 권했다(2026-12-12 햇살중 측정 advice):
// 도구가 다가오는 수업을 준비할 일로 주지 않아, 모델이 고를 수 있는 근거가 평가 입력뿐이었다.
const LESSON_PREP_RE = /(수업\s*(준비|자료|계획|연구)|교재\s*연구|지도안|수업안|학습지|활동지|차시|진도)/;
const PREP_LIMIT = 4;

/**
 * 오늘(또는 보는 첫날)부터 until까지 내 수업을 수업 이름별로 묶어 준비할 차례로 준다.
 * "2학년 과학: 12월 14일(월) 11:25부터 3번" — 가장 가까운 수업이 앞이다. 지난 수업은 넣지 않는다.
 * @returns {{ lines: string[], nearest: string }}
 */
export const classPrepLines = (events = [], fromDay, untilDay, limit = PREP_LIMIT) => {
  const groups = new Map();
  for (const item of events) {
    if (item?.kind !== "class") continue;
    const span = eventSpan(item);
    if (!span || span.from < fromDay || span.from > untilDay) continue;
    const name = String(item.title || "").trim();
    if (!name) continue;
    const group = groups.get(name);
    if (group) group.count += 1;
    else groups.set(name, { name, first: item, count: 1 });
  }
  const ordered = [...groups.values()];
  const lines = ordered
    .slice(0, limit)
    // 조사 고정: "부터"는 앞말 받침과 상관없다.
    .map(({ name, first, count }) => `${name}: ${spanLabel(first)}${count > 1 ? `부터 ${count}번` : ""}`);
  if (ordered.length > limit) lines.push(`그 밖의 수업 ${ordered.length - limit}개`);
  const nearest = ordered.length ? `${spanLabel(ordered[0].first)} 「${ordered[0].name}」` : "";
  return { lines, nearest };
};

/**
 * 한 주를 봐 달라는데 그 주의 학교 날(월~금)이 모두 지났고 준비를 묻는 말이면, 준비는 다음 주가 대상이다.
 * 토요일에 "이번 주 수업 준비"를 물었더니 이미 끝난 월~금 수업을 준비 목록으로 냈다(#757).
 * 다음 주 월요일을 돌려준다. 바꿀 일이 아니면 "".
 */
export const prepWeekShift = ({ from, days, today, message }) => {
  if (days < 5 || from > today || !PREP_RE.test(String(message || ""))) return "";
  const to = addDays(from, days - 1);
  for (let day = today; day <= to; day = addDays(day, 1)) {
    const w = weekdayOf(day);
    if (w >= 1 && w <= 5) return "";
  }
  let next = addDays(today, 1);
  while (weekdayOf(next) !== 1) next = addDays(next, 1);
  return next;
};

const THIS_WEEK_RE = /이번\s?주|금주/;
const WEEK_WORD_RE = /이번\s?주|다음\s?주|금주|차주/;

/**
 * 일요일에 「이번 주」를 물었는데 지난 월~오늘(일)을 읽으려 하면, 캘린더 화면처럼 오늘(일)~토요일로 읽는다.
 * 2026-12-13(일) #901: 캘린더는 12/13~12/19를 이번 주로 보여 주는데 Alter는 12/7~12/13 일정을 이번 주로 답했다.
 * 바꿀 첫날을 돌려준다. 바꿀 일이 아니면 "".
 */
export const calendarWeekShift = ({ from, days, today, message }) => {
  if (weekdayOf(today) !== 0 || !THIS_WEEK_RE.test(String(message || ""))) return "";
  if (days < 5 || from >= today || addDays(from, days - 1) > today) return "";
  return today;
};

const getMyDay = defineTool({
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
    "오늘·내일·이번 주·다음 주를 정리해 달라면 get_my_day 하나로 보세요(일정·할 일을 따로 부르지 않음). 한 주는 달력 줄의 그 주 첫날을 date로, days 7.",
    "get_my_day 답 순서: 일정(schedule 날짜·제목 그대로) → 챙길 것(checklist 줄 그대로) → 다가오는 일(ahead) → firstStep을 먼저 하라고 권하는 한 줄.",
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
    const message = ctx.userMessage ?? ctx.message ?? "";
    const calendarStart = rawArgs.shifted ? "" : calendarWeekShift({ from, days, today, message });
    if (calendarStart) {
      const week = await getMyDay.handler(ctx, { date: calendarStart, days: 7, shifted: true });
      if (week?.error) return week;
      const basis = `오늘이 일요일이라 이번 주는 캘린더 화면과 같은 기간(${dayLabel(today)}~${dayLabel(addDays(today, 6))})으로 읽었습니다.`;
      return {
        ...week,
        weekShift: basis,
        summary: `${basis} 답 첫 줄에서 이 기간을 밝히세요. ${week.summary}`,
        answerFacts: [`이번 주 기준: ${dayLabel(today)}~${dayLabel(addDays(today, 6))}(캘린더 화면과 같은 일~토)`, ...(week.answerFacts || [])],
      };
    }
    const shiftTo = rawArgs.shifted ? "" : prepWeekShift({ from, days, today, message });
    if (shiftTo) {
      const next = await getMyDay.handler(ctx, { date: shiftTo, days: 5, shifted: true });
      if (next?.error) return next;
      const ended = `오늘(${dayLabel(today)})은 주말이라 ${dayLabel(from)}~${dayLabel(addDays(from, days - 1))} 주의 수업은 모두 끝났습니다. 준비는 다음 주(${dayLabel(shiftTo)}~${dayLabel(addDays(shiftTo, 4))})를 기준으로 읽었습니다.`;
      return {
        ...next,
        weekShift: ended,
        summary: `${ended} 답 첫 줄에서 이 점을 말하고, 끝난 수업을 준비할 것으로 나열하지 마세요. 지난 수업에 남은 일(평가 입력 등)은 checklist에 있는 것만 '남은 일'로 따로 말하세요. ${next.summary}`,
        display: `다음 주 준비로 봄 · ${next.display || ""}`.trim(),
        answerFacts: [`이번 주 수업은 끝남, 준비는 다음 주(${dayLabel(shiftTo)}~) 기준`, ...(next.answerFacts || [])],
      };
    }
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
      // 수업 준비: 오늘(지난 날을 보면 오늘, 앞날을 보면 그 첫날)부터 7일 뒤까지 내 수업. events는 일정·학교 일정과 같은 순서(시각순).
      const prepFrom = from < today ? today : from;
      const prep = classPrepLines(events, prepFrom, addDays(prepFrom, AHEAD_DAYS - 1));
      const asksLessonPrep = LESSON_PREP_RE.test(String(ctx.userMessage ?? ctx.message ?? ""));
      const ahead = events.filter((item) => {
        const span = eventSpan(item);
        return span && span.from > to && item.kind !== "class";
      });
      const schedule = byDayLines(agendaByDay(inRange, from, to));

      const orderedBoard = orderSchoolTodos(schoolTodos?.items || []);
      const courseItems = partitionCourseTodos(courseTodos?.items || []).todos.map(projectCourseTodo);
      const lines = todoLines(orderedBoard, courseItems, ctx.now ? new Date(ctx.now) : new Date());
      const mine = lines.length ? lines.map((line, i) => `${i + 1}. ${line}`).join("\n") : "선생님이 할 일 없음";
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
      // 일정·할 일 밖의 원천(리마인더·받은 메시지·내 활동 마감)과 시간 셈(겹침·빈 시간·바쁜 날).
      const now = ctx.now ? new Date(ctx.now) : new Date();
      // 받은 것(채팅·알림)은 오늘 하루를 볼 때만 읽는다. 한 주 미리 보기는 일정과 할 일로 충분하다.
      const isToday = from === today;
      const [extras, workday] = await Promise.all([
        loadDayExtras(ctx, {
          rangeStart,
          rangeEnd: new Date(seoulDateTime(to, "00:00").getTime() + DAY_MS - 1),
          closingEnd: new Date(seoulDateTime(addDays(to, 1), "00:00").getTime() + DAY_MS - 1),
          now,
          inbox: isToday && days === 1,
        }),
        days === 1 ? (ctx.deps?.loadWorkday || loadWorkday)(ctx).catch(() => null) : null,
      ]);
      const reminders = reminderLines(extras.reminders, today);
      const overdueLines = reminderLines(
        extras.reminders.filter((r) => r.overdue),
        today
      );
      const inbox = [...chatLines(extras.chats, today), ...noticeLines(extras.notices)];
      const directLines = chatLines(
        extras.chats.filter((c) => c.kind === "direct"),
        today
      );
      const closing = closingLines(extras.closing, today);
      // 지난 날의 겹침·바쁜 날은 할 일이 아니다. 토요일에 "이번 주"를 물었더니 화·목 겹침을 '먼저 확인할 것'으로 권했다
      // (2026-12-12 햇살중 측정). 셈은 오늘부터만 하고, 지난 날을 뺐다는 사실을 준다.
      const aheadFrom = from < today ? today : from;
      const clashes = aheadFrom <= to ? findClashes(inRange, aheadFrom, to).map((c) => c.line) : [];
      const passed = from < today ? `${dayLabel(from)}부터 ${dayLabel(addDays(today, -1) < to ? addDays(today, -1) : to)}까지는 지난 날이라 겹침·바쁜 날 셈에서 뺐습니다. 지난 일정을 할 일로 권하지 마세요.` : "";
      const nowMinutes = isToday ? Number(seoulParts(now).time.slice(0, 2)) * 60 + Number(seoulParts(now).time.slice(3, 5)) : null;
      const blocks = days === 1 ? freeBlocks(inRange, from, { workday, nowMinutes }) : [];
      const busiest =
        days > 1 && aheadFrom <= to ? busiestDay(dayLoads(agendaByDay(inRange, aheadFrom, to), inRange)) : null;
      const links = dayLinks({
        events: [...inRange, ...ahead],
        gapLines,
        dueLines,
        meetingNote,
        clashLines: clashes,
        closingLines: closingLines(urgentClosing(extras.closing, today), today),
        overdueLines,
        directLines,
        approvalLines: lines.filter((line) => /^결재:/.test(line)),
        free: blocks.length && lines.length ? { blocks, tasks: lines } : null,
      });

      // 답의 '챙길 것'은 코드가 고른 줄을 그대로 쓴다. 모델에게 mine·links·평가 빈칸을 섞어 쓰라고 하면
      // 저가 모델은 할 일 목록(수업 이름만 있는 줄)을 옮기고 이음을 버렸다(2026-12-12 하루 평가 2번).
      // 수업 준비를 말한 턴이면 가장 가까운 수업의 다음 차시 자료가 먼저 할 일이다. 평가 빈칸은 그 뒤로 둔다.
      const prepStep =
        asksLessonPrep && prep.nearest
          ? `수업 준비: ${prep.nearest} 다음 차시 자료(지도안·학습지)부터 준비하기. 수업계획서의 다음 차시로 지도안 초안을 바로 써 드릴 수 있음`
          : "";
      if (prepStep) links.unshift(prepStep);
      const checklist = [...links];
      if (!checklist.length) checklist.push(...lines.slice(0, 4));
      if (waiting) checklist.push(waiting);

      const period = days === 1 ? `${from === today ? "오늘 " : ""}${dayLabel(from)}` : `${dayLabel(from)}~${dayLabel(to)}`;
      const classes = inRange.filter((item) => item.kind === "class").length;
      // 하루만 볼 때 그날 수업이 없으면(주말·휴일) 다음 수업 있는 날을 같이 준다. "오늘 없음"만으로는 다음 준비를 못 한다.
      const nextSchoolDay = days === 1 && !classes ? nextSchoolDayLine(events, to) : "";
      const head = `${period}: 수업 ${classes}개, 일정 ${inRange.length - classes}건. 내가 할 일 ${mineCount}가지${
        aheadLines.length ? `, 이후 7일 다가오는 일 ${aheadLines.length}건` : ""
      }${clashes.length ? `, 시간 겹침 ${clashes.length}건` : ""}`;
      const freeTime = blocks.length ? `${freeLine(blocks)}${workday?.source ? ` (기준: ${workday.source})` : " (시간표 양식이 없어 그날 첫 일정과 마지막 일정 사이로 셈, 점심시간이 들어 있을 수 있음)"}` : "";
      // 읽지 못한 원천을 알린다. 없다고 말하지 않게(읽지 못한 것과 없는 것은 다르다).
      const notRead = extras.unread.map((key) => UNREAD_LABEL[key] || key);
      // 답이 꼭 옮길 사실은 시험 날짜 하나다. links(시험 전 평가 빈칸 등)는 '먼저 할 한 가지'의 근거라
      // 사실로 붙이면 답이 같은 내용을 다른 말로 이미 했어도 숫자 모양이 달라 끝에 되풀이됐다(2026-12-11 하루 평가 2차 1·2번).
      const facts =
        aheadLines.length && EXAM_RE.test(aheadLines.join(" "))
          ? [`다가오는 일: ${aheadLines.find((line) => EXAM_RE.test(line))}`]
          : [];
      const extrasNote = [
        reminders.length || inbox.length ? " 리마인더(reminders)·받은 것(inbox)이 있으면 챙길 것 뒤에 한 줄씩." : "",
        busiest ? " 한 주에서 가장 바쁜 날(busiest)을 한 줄로." : "",
        notRead.length ? ` ${notRead.join("·")}${particle(notRead[notRead.length - 1], "은/는")} 읽지 못했으니 없다고 말하지 마세요.` : "",
      ].join("");
      // 한 주를 물었으면 답 첫 줄에 어느 기간으로 봤는지 적게 한다. 일요일 바꿈이 없을 때도 같다(#901 재시험:
      // 기간은 맞았지만 첫 줄이 「이번 주 일정입니다.」뿐이라 어느 주인지 알 수 없었다).
      const weekWord = !rawArgs.shifted && days >= 5 ? String(message).match(WEEK_WORD_RE)?.[0] : "";
      const weekLead = weekWord ? `답 첫 줄은 「${weekWord.replace(/(이번|다음)\s?주/, "$1 주")}(${period}) 일정입니다」처럼 이 기간을 넣어 시작하세요. ` : "";
      return {
        summary: `${weekLead}${head}. 답은 일정(schedule) → 챙길 것(checklist) → 다가오는 일(ahead) 순서로 짧게. 날짜·차례·일정 제목(괄호 안 이름까지)은 그대로 옮기고, 챙길 것은 checklist 줄을 하나씩 그대로 쓰세요.${extrasNote}${
          links.length ? " 마지막 한 줄은 firstStep을 먼저 하라고 권하는 말로(왜인지 한 마디)." : ""
        }${
          nextSchoolDay ? " 이날 수업이 없으니 nextSchoolDay(다음 수업 있는 날)도 한 줄로 말하세요." : ""
        }${
          prepStep
            ? " 선생님이 수업 준비를 말했으니 다가오는 수업(classPrep)을 챙길 것보다 먼저 말하고, 평가 입력은 그다음 할 일로 두세요. 끝에 가장 가까운 수업의 다음 차시 지도안을 써 드릴지 한 줄로 물으세요."
            : ""
        }`,
        display: head,
        schedule,
        ...(nextSchoolDay ? { nextSchoolDay } : {}),
        ...(prep.lines.length ? { classPrep: prep.lines } : {}),
        ...(checklist.length ? { checklist } : {}),
        mine,
        ...(waiting ? { waiting } : {}),
        ...(gapLines.length ? { evaluationGaps: gapLines } : {}),
        ...(aheadLines.length ? { ahead: aheadLines } : {}),
        ...(reminders.length ? { reminders } : {}),
        ...(inbox.length ? { inbox } : {}),
        ...(closing.length ? { closing } : {}),
        ...(clashes.length ? { clashes } : {}),
        ...(passed ? { passed } : {}),
        ...(freeTime ? { freeTime } : {}),
        ...(busiest ? { busiest: busiest.line } : {}),
        ...(notRead.length ? { notRead } : {}),
        ...(links.length ? { firstStep: links[0], links } : {}),
        ...(facts.length ? { answerFacts: facts } : {}),
      };
    } catch (err) {
      logger.error(`alter get_my_day: ${err.message}`);
      return { summary: "하루 정리를 불러오지 못했습니다.", error: "하루 정리를 불러오지 못했습니다." };
    }
  },
});

export default getMyDay;
