/**
 * 하루·한 주 정리. 일정·할 일·평가 빈칸·다가오는 일을 한 번에 읽고, 날짜와 차례와 연결은 코드가 정한다.
 *
 * 2026-12-11 하루 평가(브리핑 2문항): 모델이 get_my_calendar와 get_my_todos를 따로 불러 이었더니
 * ① 다른 선생님 수업의 확인 대기를 '오늘 챙길 일'로 나열하고 ② 다음 주 기말고사와 남은 평가 빈칸을 잇지 못하고
 * ③ 조언이 없고 ④ 여러 날 시험의 가운데 날을 빠뜨렸다. 이음과 날짜는 저가 모델에게 맡기지 않는다.
 */

import { sayJoin } from "../../core/say.js";
import { shownParts } from "../../core/sayLine.js";
import { dayHeadPieces } from "../lib/readParts.js";
import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { getSchoolTodosForUser } from "../../../services/schoolTodos.js";
import { getCourseTodosForUser } from "../../../services/schoolCourseTodos.js";
import { defineTool } from "../defineTool.js";
import { clip } from "../lib/compact.js";
import { notInEvent } from "../lib/chatOnly.js";
import { loadCourseEvaluations } from "../lib/courseEvaluations.js";
import { evaluationGapLines, notStartedLabels, studentGapNote } from "../lib/evaluationGaps.js";
import { meetingStudentNote } from "../lib/meetingPrep.js";
import { gateTeacher } from "../lib/readGate.js";
import { particle } from "../../core/particle.js";
import { studentOf } from "../lib/sharedAppointment.js";
import { listPersonalCalendarEvents } from "../lib/personalCalendar.js";
import { listSchoolCalendarEvents } from "../lib/schoolCalendar.js";
import { DATE_RE, wallDateTime, wallParts, wallStamp, wallRangeEdge, zoneOpt } from "../lib/wallTime.js";
import { addDays, agendaByDay, byDayLines, dayLabel, eventSpan, spanLabel, weekLeadNote } from "../lib/dayAgenda.js";
import { dayLinks, dueSoon, EXAM_RE, examClasses, freeDues, isExamEvent, needsCare, nextSchoolDayLine, urgentClosing } from "../lib/dayLinks.js";
import { busiestDay, dayLoads, findClashes, freeBlocks, freeLine } from "../lib/dayModel.js";
import { chatLines, closingLines, loadDayExtras, loadWorkday, noticeLines, reminderLines } from "../lib/daySources.js";
import { orderSchoolTodos, todoLines, partitionCourseTodos, projectCourseTodo, waitingLine } from "../lib/todoProjection.js";
import { stated, withMustSay } from "../../core/counts.js";
import { asksDayAdvice, asksDaySummary, asksFreeTimeUse, asksLessonPrep } from "../../routing/rules/dayAsk.js";
import { adviceAnswer, dayPlan, keepAdvice } from "../lib/dayPlan.js";
import { dayBrief, keepBrief } from "../lib/dayBrief.js";
import { calendarWeekShift, classPrepLines, prepWeekShift, viewSpan } from "../lib/dayPrep.js";

// 예전 자리에서 가져다 쓰던 곳(시험)을 위해 그대로 내보낸다.
export { calendarWeekShift, classPrepLines, dayLinks, evaluationGapLines, examClasses, nextSchoolDayLine, notStartedLabels, prepWeekShift, studentGapNote };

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
  "plan", // 조언 질문: 코드가 고른 2~3개 차례(dayPlan)
]);

const AHEAD_DAYS = 7;
const AHEAD_LIMIT = 6;
const CLASS_SOURCES = new Set(["enrollment", "syllabus"]);
const MEETING_RE = /상담|면담/;
const UNREAD_LABEL = { reminders: "리마인더", chats: "메시지", notices: "알림", closing: "활동 마감" };

const project = (kind, at) => (event) => ({
  kind: kind === "school" ? "school" : CLASS_SOURCES.has(event?.sourceType) ? "class" : "personal",
  title: clip(event?.title, 80),
  start: wallStamp(event?.start, event?.isAllDay === true, at),
  end: wallStamp(event?.end, event?.isAllDay === true, at),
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

const input = z
  .object({
    date: z.string().regex(DATE_RE).optional().describe("첫날 YYYY-MM-DD. 없으면 오늘"),
    days: z.number().int().min(1).max(7).optional().describe("며칠을 볼지. 하루면 1, 한 주면 7"),
  })
  .strict();

const getMyDay = defineTool({
  name: "get_my_day", mcp: "off", studentData: true,
  label: "하루 정리",
  description:
    "내 하루·며칠의 첫 도구(정리·오늘 무엇부터·빈 시간·수업·시험 앞): 일정·겹침·빈 시간·할 일·마감·다가오는 일을 읽음. 행사 준비는 아님.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  stores: /* 부르지 않고 「없음」 답 막기(#1489) */ ["리마인더", "할 일"],
  untrustedOutput: true,
  include: notInEvent,
  promptHints: [
    "오늘·내일·이번 주·다음 주정리는 get_my_day 하나로 보세요(일정·할 일 따로 안 부름). 한 주는 달력 줄의 그 주 첫날을 date로, days 7.",
    "get_my_day 정리 답: brief 본문(머리·「- 」 줄)을 그대로 옮기고 끝에 firstStep 한 줄(「먼저 …」로 시작하면 그대로, 아니면 그 일을 먼저 하라고 권하는 말로).",
  ],
  async handler(ctx, rawArgs = {}) {
    const gate = await gateTeacher(ctx);
    if (!gate.ok) return { ...gate.error };
    if (!ctx.academyId || !ctx.user?._id || !ctx.school) {
      return { summary: "사용자 정보가 없습니다.", error: "사용자 정보가 없습니다." };
    }
    const today = wallParts(ctx.now ? new Date(ctx.now) : new Date(), ctx).date;
    const message = ctx.userMessage ?? ctx.message ?? "";
    const { from, days, said } = viewSpan(rawArgs, today, message);
    const calendarStart = rawArgs.shifted || said ? "" : calendarWeekShift({ from, days, today, message });
    if (calendarStart) {
      const week = await getMyDay.handler(ctx, { date: calendarStart, days: 7, shifted: true });
      if (week?.error) return week;
      const basis = `이번 주는 캘린더 화면과 같은 일~토 기간(${dayLabel(calendarStart)}~${dayLabel(addDays(calendarStart, 6))})으로 읽었습니다.`;
      return {
        ...week,
        weekShift: basis,
        summary: `${basis} 답 첫 줄에서 이 기간을 밝히세요. ${week.summary}`,
        mustSay: [stated("이번 주 기준", `${dayLabel(calendarStart)}~${dayLabel(addDays(calendarStart, 6))}(캘린더 화면과 같은 일~토)`), ...(week.mustSay || [])],
      };
    }
    const shiftTo = rawArgs.shifted || said ? "" : prepWeekShift({ from, days, today, message });
    if (shiftTo) {
      const next = await getMyDay.handler(ctx, { date: shiftTo, days: 5, shifted: true });
      if (next?.error) return next;
      const ended = `오늘(${dayLabel(today)})은 주말이라 ${dayLabel(from)}~${dayLabel(addDays(from, days - 1))} 주의 수업은 모두 끝났습니다. 준비는 다음 주(${dayLabel(shiftTo)}~${dayLabel(addDays(shiftTo, 4))})를 기준으로 읽었습니다.`;
      return {
        ...next,
        weekShift: ended,
        summary: `${ended} 답 첫 줄에서 이 점을 말하고, 끝난 수업을 준비할 것으로 나열하지 마세요. 지난 수업에 남은 일(평가 입력 등)은 checklist에 있는 것만 '남은 일'로 따로 말하세요. ${next.summary}`,
        display: sayJoin(["다음 주 준비로 봄 · ", next.display || ""]).trim(),
        mustSay: [stated("이번 주 수업은 끝남", `준비는 다음 주(${dayLabel(shiftTo)}~) 기준`), ...(next.mustSay || [])],
      };
    }
    const to = addDays(from, days - 1);
    const until = addDays(to, AHEAD_DAYS);
    const rangeStart = wallDateTime(from, "00:00", ctx);
    const rangeEnd = wallRangeEdge(until, "end", ctx); // 그날의 마지막 순간(서머타임으로 23·25시간인 날도 맞다)
    const seasonId = String(ctx.seasonId || ctx.season?._id || "");
    const loadPersonal = ctx.listPersonalEvents || listPersonalCalendarEvents;
    const loadSchool = ctx.listSchoolEvents || listSchoolCalendarEvents;
    const loadSchoolTodos = ctx.deps?.getSchoolTodosForUser || getSchoolTodosForUser;
    const loadCourseTodos = ctx.deps?.getCourseTodosForUser || getCourseTodosForUser;
    const loadEvals = ctx.loadCourseEvaluations || loadCourseEvaluations;
    try {
      const [personal, school, schoolTodos, courseTodos] = await Promise.all([
        loadPersonal(ctx.academyId, ctx.user._id, rangeStart, rangeEnd, { ...(seasonId ? { seasonId } : {}), ...zoneOpt(ctx) }),
        loadSchool(ctx.academyId, ctx.school._id, rangeStart, rangeEnd, zoneOpt(ctx)),
        loadSchoolTodos(ctx.academyId, ctx.school, ctx.user, seasonId || null),
        loadCourseTodos(ctx.academyId, ctx.school, ctx.user, seasonId || null),
      ]);
      const events = dedupe(
        [...(personal || []).map(project("personal", ctx)), ...(school || []).map(project("school", ctx))].sort(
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
      const lessonPrep = asksLessonPrep(message);
      const ahead = events.filter((item) => {
        const span = eventSpan(item);
        return span && span.from > to && item.kind !== "class";
      });
      const schedule = byDayLines(agendaByDay(inRange, from, to));

      const orderedBoard = orderSchoolTodos(schoolTodos?.items || []);
      const courseItems = partitionCourseTodos(courseTodos?.items || []).todos.map(projectCourseTodo);
      const lines = todoLines(orderedBoard, courseItems, ctx.now ? new Date(ctx.now) : new Date(), ctx);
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
      const dueLines = dueSoon(schoolTodos?.items || [], from, until, ctx);
      const aheadLines = ahead.slice(0, AHEAD_LIMIT).map((item) => `${spanLabel(item)} ${item.title}${item.kind === "school" ? "(학교)" : ""}`);
      // 상담 제목에 학생 이름이 있으면 그 학생의 내 수업 평가 빈칸을 읽어 '상담 전 준비'에 잇는다.
      const meetingEvent = [...inRange, ...ahead].find((item) => MEETING_RE.test(item?.title || ""));
      const meetingStudent = meetingEvent ? studentOf(meetingEvent.title) : "";
      const meetingNote = await meetingStudentNote(
        { academyId: ctx.academyId, schoolId: ctx.school._id, seasonId, user: ctx.user, registration: ctx.registration },
        { name: meetingStudent, notStarted, loadEvals, loadRecords: ctx.loadStudentRecords }
      );
      // 일정·할 일 밖의 원천(리마인더·받은 메시지·내 활동 마감)과 시간 셈(겹침·빈 시간·바쁜 날).
      const now = ctx.now ? new Date(ctx.now) : new Date();
      // 받은 것(채팅·알림)은 오늘 하루를 볼 때만 읽는다. 한 주 미리 보기는 일정과 할 일로 충분하다.
      const isToday = from === today;
      const [extras, workday] = await Promise.all([
        loadDayExtras(ctx, {
          rangeStart,
          rangeEnd: wallRangeEdge(to, "end", ctx),
          closingEnd: wallRangeEdge(addDays(to, 1), "end", ctx),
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
      const clashRows = aheadFrom <= to ? findClashes(inRange, aheadFrom, to) : [];
      const clashes = clashRows.map((c) => c.line);
      const passed = from < today ? `${dayLabel(from)}부터 ${dayLabel(addDays(today, -1) < to ? addDays(today, -1) : to)}까지는 지난 날이라 겹침·바쁜 날 셈에서 뺐습니다. 지난 일정을 할 일로 권하지 마세요.` : "";
      const nowMinutes = isToday ? Number(wallParts(now, ctx).time.slice(0, 2)) * 60 + Number(wallParts(now, ctx).time.slice(3, 5)) : null;
      const blocks = days === 1 ? freeBlocks(inRange, from, { workday, nowMinutes }) : [];
      const busiest =
        days > 1 && aheadFrom <= to ? busiestDay(dayLoads(agendaByDay(inRange, aheadFrom, to), inRange)) : null;
      const links = dayLinks({
        events: [...inRange, ...ahead],
        gapLines,
        dueLines,
        meetingNote,
        clashLines: clashes, dues: freeDues(clashRows, urgentClosing(extras.closing, today, from)),
        closingLines: closingLines(urgentClosing(extras.closing, today, from), today),
        overdueLines,
        directLines,
        approvalLines: todoLines(orderedBoard.filter((item) => item?.kind === "approve"), [], now, ctx),
        free: blocks.length ? { blocks, tasks: lines } : null,
      });

      // 답의 '챙길 것'은 코드가 고른 줄을 그대로 쓴다. 모델에게 mine·links·평가 빈칸을 섞어 쓰라고 하면
      // 저가 모델은 할 일 목록(수업 이름만 있는 줄)을 옮기고 이음을 버렸다(2026-12-12 하루 평가 2번).
      // 수업 준비를 말한 턴이면 가장 가까운 수업의 다음 차시 자료가 먼저 할 일이다. 평가 빈칸은 그 뒤로 둔다.
      const prepStep =
        lessonPrep && prep.nearest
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
      const firstClass = days === 1 ? inRange.find((item) => item.kind === "class" && !item.allDay) : null; // 첫 수업 시각(하루만)
      const head = `${period}: 수업 ${classes}개${firstClass ? `(첫 수업 ${String(firstClass.start).slice(11, 16)})` : ""}, 일정 ${inRange.length - classes}건. 내가 할 일 ${mineCount}가지${
        aheadLines.length ? `, 이후 7일 다가오는 일 ${aheadLines.length}건` : ""
      }${clashes.length ? `, 시간 겹침 ${clashes.length}건` : ""}`;
      const freeTime = blocks.length ? `${freeLine(blocks)}${workday?.source ? ` (기준: ${workday.source})` : " (시간표 양식이 없어 그날 첫 일정과 마지막 일정 사이로 셈, 점심시간이 들어 있을 수 있음)"}${blocks.schoolDay ? `. 「${blocks.schoolDay}」 날이라 시험 감독처럼 일정에 없는 일은 빼지 못함` : ""}` : "";
      // 읽지 못한 원천을 알린다. 없다고 말하지 않게(읽지 못한 것과 없는 것은 다르다).
      const notRead = extras.unread.map((key) => UNREAD_LABEL[key] || key);
      // 답이 꼭 옮길 사실은 시험 날짜 하나다(links를 사실로 붙이면 답 끝에 되풀이됨, 12-11 2차). 시험은 학교 일정만: 다가오는 줄 글자로 고르면
      // 「[Muse 시험] … 양식 마감」을 시험으로 꼭 말하게 해 되돌림이 돌았다(daybrief2 r12). 물은 기간에 시험이 있으면 답이 그 시험을 다루니 뒤 시험은 안 붙임(r13).
      const examLine = aheadLines[ahead.slice(0, AHEAD_LIMIT).findIndex(isExamEvent)]; // 없으면 [-1]은 undefined
      const facts = examLine && !inRange.some(isExamEvent) && (!String(message).trim() || asksDaySummary(message) || EXAM_RE.test(message)) /* 말 없는 정리·정리·시험을 물을 때만 */ ? [stated("다가오는 일", examLine)] : [];
      // 먼저 할 한 가지는 정리·조언 모두 dayPlan(늦어도 언제까지 차례)이 고르고, 조언을 물으면 답 꼴도 그 2~3개 차례다.
      const plan = !prepStep ? dayPlan({ nowStamp: wallStamp(now, false, ctx), today, from, to, events, clashes: clashRows, reminders: extras.reminders, closing: (days === 1 ? urgentClosing(extras.closing, today, from) : extras.closing.filter(needsCare)), todos: lines, blocks, freeOnly: asksFreeTimeUse(message) }) : null;
      // 다른 날을 물었는데 그날 일정을 「오늘 일정」이라 적었다(db43 db2-reminder, db44 db2-deadline).
      const otherDay = days === 1 && from !== today ? `물은 날은 ${dayLabel(from)}이고 오늘은 ${dayLabel(today)}입니다. 물은 날을 「오늘」이라고 적지 마세요. ` : "";
      const lead = `${otherDay}${weekLeadNote({ message, days, shifted: rawArgs.shifted, period, turnFacts: ctx.turnFacts })}`;
      if (asksDayAdvice(message) && plan?.steps.length) return keepAdvice(ctx.turnFacts, plan, adviceAnswer({ lead, head, plan, freeTime, busiest: busiest?.line, passed, notRead, mustSay: withMustSay(plan.ahead && EXAM_RE.test(message) ? [stated("다가오는 시험", plan.ahead)] : []) })); // 조언은 시험을 물었을 때만 시험이 꼭 말할 사실(r5: 「뭐부터」에 시험 주간을 끼워 넣는 되돌림)
      const brief = keepBrief(ctx.turnFacts, dayBrief({ schedule, days, checklist, reminders, inbox, ahead: aheadLines, classPrep: prep.lines, prepFirst: Boolean(prepStep), nextSchoolDay, busiest: busiest?.line }), plan, links.length ? null : ahead.map((item) => item.title).filter((title) => !inRange.some((item) => item.title === title)));
      const notReadNote = notRead.length ? ` ${notRead.join("·")}${particle(notRead[notRead.length - 1], "은/는")} 읽지 못했으니 없다고 말하지 마세요.` : "";
      return {
        // 본문 꼴은 코드가 짓는다(lib/dayBrief.js). 모델은 묻는 말에 맞는 줄을 고르고, 정리면 본문을 그대로 옮긴다.
        summary: `${lead}${head}. 묻는 말에 맞춰 답하세요. 무엇부터·조언·빈 시간을 물으면 일정을 늘어놓지 말고 brief의 챙길 것에서 2~3개를 차례대로(시각·빈 시간과 함께) 권하세요. 정리를 물으면 brief를 머리(**…**)와 「- 」 줄 그대로 옮기세요(번호를 붙이거나 머리를 항목으로 바꾸지 말 것).${notReadNote}${
          plan?.firstLine || (!links.length && plan?.noneLine) ? " 마지막 한 줄은 firstStep을 그대로(다른 말로 바꾸지 말 것)." : links.length ? " 마지막 한 줄은 firstStep을 먼저 하라고 권하는 말로(왜인지 한 마디)." : ""
        }${prepStep ? " 끝에 가장 가까운 수업의 다음 차시 지도안을 써 드릴지 한 줄로 물으세요." : ""}`,
        brief,
        display: shownParts(head, dayHeadPieces({ from, to, days, today, classes, first: firstClass ? String(firstClass.start).slice(11, 16) : "", events: inRange.length - classes, mine: mineCount, ahead: aheadLines.length, clashes: clashes.length })),
        schedule,
        ...(prep.lines.length ? { classPrep: prep.lines } : {}),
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
        ...(links.length ? { firstStep: plan?.firstLine?.text || links[0], links } : plan?.firstLine || plan?.noneLine ? { firstStep: plan.firstLine?.text || plan.noneLine } : {}), // 먼저 할 한 가지: 조언과 같은 dayPlan 줄(까닭까지 코드가 지음)
        ...withMustSay(facts),
      };
    } catch (err) {
      logger.error(`alter get_my_day: ${err.message}`);
      return { summary: "하루 정리를 불러오지 못했습니다.", error: "하루 정리를 불러오지 못했습니다." };
    }
  },
});

export default getMyDay;
