/**
 * 이번 말에 나온 사람·반·수업의 시간표와 쉬는 날을 한 장으로 모은다.
 *
 * 시간표를 맞춰 보는 일은 도구를 넷 넘게 불러야 했다. 저가 모델은 그중 하나를 빠뜨리고(다른 교사의 시간표, 학교 교시표)
 * 「확인할 수 없습니다」로 끝내거나, 공휴일과 이미 지난 교시를 남은 수업으로 셌다(2027-01-01 새 비교 24개에서 맞춰 보는 일 여섯 개만 0.5점).
 * 무엇이 겹치고 비는지는 코드가 셈하고, 모델은 읽고 답한다.
 *
 * 수업 목록(교사·시간·강의실)은 그 학기 교사가 화면에서 모두 보는 정보다(courseReach.js). 학생별 수강은 내가 담임·부담임인 반의 수업 이름을 모을 때만 읽는다.
 */
import { logger } from "../../../log/logger.js";
import { Enrollment, Registration, Season, Syllabus } from "../../../models/index.js";
import { koDateLabel, kstToday, mentionedDates } from "../../core/koDates.js";
import { dayKey } from "../../core/time.js";
import { dataBlock } from "../../core/untrusted.js";
import { formTimeRows } from "./afterSchool.js";
import { clip } from "./compact.js";
import { teachesCourse } from "./courseRole.js";
import { EXAM_RE } from "./dayLinks.js";
import { FIXED_HOLIDAYS, asksRemaining, readSchoolEvents } from "./remainingClasses.js";
import { blockDay, blockPeriod } from "./timeBlock.js";
import { wallParts, wallStamp } from "./wallTime.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const AHEAD_DAYS = 20;
const COURSES = 400;
const NAMED_COURSES = 8;
const TITLE_CHARS = 40;
const weekdayName = new Intl.DateTimeFormat("ko-KR", { weekday: "short", timeZone: "UTC" });
/** 월요일부터. 학교 시간표의 요일 글자와 같다 */
const WEEKDAYS = Array.from({ length: 7 }, (_, i) => weekdayName.format(Date.UTC(2024, 0, 1 + i)));
const PERIOD = "교시";
const LESSON = "수업";
const MY_CLASS = "우리 반";
const TIMETABLE = "시간표";
const TEACHER = "선생";
const BEFORE = "전에";
const SURE_NAME = 3; // 두 글자 이름은 다른 낱말에 들 수 있어 「선생」이 붙었을 때만 사람으로 본다
export const SHEET_TAG = "school_timetable";
export const SHEET_NOTE = `${SHEET_TAG}에 이번 말과 관련된 시간표·교시 시각·쉬는 날·빈 교시를 코드가 모아 두었습니다. 이것을 다시 읽지 않고 그대로 씁니다. 끝난 교시와 쉬는 날의 수업은 남은 수업이 아니고 바꾸거나 잡을 수도 없습니다. 말한 사람의 시간표가 있으면 모른다고 하지 않습니다.`;

const idOf = (value) => String(value?._id ?? value ?? "");
const stampOf = (t) => dayKey(t, "UTC");
const weekdayOf = (t) => WEEKDAYS[(new Date(t).getUTCDay() + 6) % 7];
const minutes = (clock) => Number(String(clock).slice(0, 2)) * 60 + Number(String(clock).slice(3, 5));
const titleOf = (event) => clip(event?.title, TITLE_CHARS);

/** 수업들의 요일·교시 칸. 교시로 읽히지 않는 시간은 뺀다. */
export const slotsOf = (courses = []) =>
  courses
    .flatMap((course) => (course.time || []).map((block) => ({ course, day: blockDay(block), period: blockPeriod(block), start: block.start, end: block.end })))
    .filter((one) => one.day && one.period != null)
    .sort((a, b) => WEEKDAYS.indexOf(a.day) - WEEKDAYS.indexOf(b.day) || a.period - b.period);

/** 교시표. 학기 시간표 양식에서 읽고, 없으면 수업에 적힌 시각에서 모은다. */
export const periodsOf = (rows = [], slots = []) => {
  const out = new Map();
  for (const row of rows) {
    const period = blockPeriod({ label: row.label });
    if (period != null && row.start && row.end) out.set(period, { start: row.start, end: row.end });
  }
  if (!out.size) for (const { period, start, end } of slots) if (start && end && !out.has(period)) out.set(period, { start, end });
  return new Map([...out].sort(([a], [b]) => a - b));
};

const weekLine = (slots, label = (slot) => clip(slot.course.classTitle, TITLE_CHARS)) =>
  WEEKDAYS.map((day) => [day, slots.filter((one) => one.day === day)])
    .filter(([, list]) => list.length)
    .map(([day, list]) => `${day} ${list.map((one) => `${one.period}${PERIOD} ${label(one)}`).join(", ")}`)
    .join(" / ") || "없음";

/** 오늘부터의 날마다: 쉬는 날인지, 그날의 행사, 이미 끝난 교시. */
const daysFrom = ({ today, last, events, periods, now, at }) => {
  const days = [];
  for (let t = today; t <= last; t += DAY_MS) {
    const stamp = stampOf(t);
    const on = events.filter((e) => {
      const start = (wallStamp(e.start, e.isAllDay === true, at) || "").slice(0, 10);
      const end = (wallStamp(e.end, e.isAllDay === true, at) || "").slice(0, 10) || start;
      return start <= stamp && end >= stamp;
    });
    const timed = on.filter((e) => e.isAllDay !== true).map((e) => ({ title: titleOf(e), start: wallStamp(e.start, false, at).slice(11, 16), end: wallStamp(e.end, false, at).slice(11, 16) }));
    const over = t === today ? [...periods].filter(([, one]) => minutes(one.end) <= now).map(([period]) => period) : [];
    days.push({ t, day: weekdayOf(t), holiday: FIXED_HOLIDAYS.get(stamp.slice(5)) || "", whole: on.filter((e) => e.isAllDay === true).map(titleOf), timed, over });
  }
  return days;
};
const notes = ({ whole, timed }) => [...whole, ...timed.map((one) => `${one.title} ${one.start}~${one.end}`)].join(", ");
const isExam = (day) => day.whole.some((title) => EXAM_RE.test(title));
const countLine = (title, list) => `- ${clip(title, TITLE_CHARS)}: ${list.length}${PERIOD}${list.length ? ` (${list.map((one) => `${koDateLabel(one.t)} ${one.period}${PERIOD}`).join(", ")})` : ""}`;

/**
 * 한 장의 글. DB를 읽지 않는다.
 * @param {{ today: number, now: number, last: number, periods: Map, events: object[], mine: object[], people: { name: string, courses: object[] }[], homeroom: { name: string, size: number, courses: { course: object, count: number }[] }|null, others: object[], at: object }} sheet now는 오늘 0시부터 지난 분
 */
export const sheetText = ({ today, now, last, periods, events = [], mine = [], people = [], homeroom = null, others = [], at }) => {
  const days = daysFrom({ today, last, events, periods, now, at });
  const school = days.filter((one) => !one.holiday && WEEKDAYS.indexOf(one.day) < 5);
  const mySlots = slotsOf(mine);
  const exam = days.findIndex(isExam);
  const until = exam > 0 ? days.slice(0, exam) : days;
  const left = until.filter((one) => !one.holiday).flatMap((one) => mySlots.filter((slot) => slot.day === one.day && !one.over.includes(slot.period)).map((slot) => ({ ...slot, t: one.t })));
  const lost = until.filter((one) => one.holiday).flatMap((one) => mySlots.filter((slot) => slot.day === one.day).map((slot) => `${koDateLabel(one.t)} ${slot.period}${PERIOD} ${clip(slot.course.classTitle, TITLE_CHARS)}(${one.holiday})`));
  const taken = [...mySlots, ...people.flatMap((one) => slotsOf(one.courses))];
  const free = people.length
    ? school.slice(0, 10).map((one) => {
        const open = [...periods].filter(([period]) => !one.over.includes(period) && !taken.some((slot) => slot.day === one.day && slot.period === period));
        const clash = open.flatMap(([period, clock]) => one.timed.filter((e) => e.start < clock.end && e.end > clock.start).map((e) => `${period}${PERIOD}에 ${e.title} ${e.start}~${e.end}`));
        return `- ${koDateLabel(one.t)}: ${open.length ? `${open.length}개 — ${open.map(([period]) => `${period}${PERIOD}`).join(", ")}` : "없음"}${[...clash, ...one.whole].length ? ` (${[...clash, ...one.whole].join(", ")})` : ""}`;
      })
    : [];
  const marked = days.filter((one) => one.holiday || one.whole.length || one.timed.length);
  const size = homeroom?.size || 0;
  const few = new Map((homeroom?.courses || []).map(({ course, count }) => [course, count]));
  return [
    periods.size ? `학교 교시: ${[...periods].map(([period, one]) => `${period}${PERIOD} ${one.start}~${one.end}`).join(", ")}` : "",
    days[0]?.over.length ? `오늘 이미 끝난 교시: ${days[0].over.map((period) => `${period}${PERIOD}`).join(", ")}` : "",
    marked.length ? `앞으로 ${days.length}일의 쉬는 날과 학교 일정:\n${marked.map((one) => `- ${koDateLabel(one.t)}: ${[one.holiday && `${one.holiday}(쉬는 날, 수업 없음)`, notes(one)].filter(Boolean).join(", ")}`).join("\n")}` : "",
    `내 수업 시간표: ${weekLine(mySlots)}`,
    ...people.map((one) => `${one.name} 선생님 수업 시간표: ${weekLine(slotsOf(one.courses))}`),
    homeroom ? `내 담임 반(${homeroom.name}, ${size}명) 학생들이 듣는 수업: ${weekLine(slotsOf([...few.keys()]), ({ course }) => `${clip(course.classTitle, TITLE_CHARS)}${few.get(course) < size ? `(${few.get(course)}명만)` : ""}`)}` : "",
    others.length ? `말한 이름의 다른 수업: ${others.map((course) => `${clip(course.classTitle, TITLE_CHARS)}(${(course.teachers || []).map((one) => one.userName).join(", ")}) ${weekLine(slotsOf([course]), () => "").trim()}`).join(" / ")}` : "",
    mySlots.length ? `오늘부터 ${exam > 0 ? `${koDateLabel(days[exam].t)} 시험 전날` : koDateLabel(last)}까지 남은 내 수업(끝난 교시와 쉬는 날은 뺐음):\n${mine.filter((course) => slotsOf([course]).length).map((course) => countLine(course.classTitle, left.filter((one) => one.course === course))).join("\n")}${lost.length ? `\n- 쉬는 날이라 없는 수업: ${lost.join(", ")}` : ""}` : "",
    free.length ? `나와 ${people.map((one) => one.name).join("·")} 선생님이 모두 수업이 없는 교시:\n${free.join("\n")}` : "",
  ].filter(Boolean).join("\n");
};

/** 말에 이름이 나온 다른 교사. 앞말에서 말한 사람도 이어진다. */
const namedTeachers = (courses, heard, me) => {
  const found = new Map();
  for (const course of courses)
    for (const teacher of course.teachers || []) {
      const name = String(teacher.userName || "").trim();
      if (!name || idOf(teacher) === me || !(heard.includes(name) && (name.length >= SURE_NAME || heard.includes(`${name} ${TEACHER}`)))) continue;
      const row = found.get(idOf(teacher)) || { name, courses: [] };
      row.courses.push(course);
      found.set(idOf(teacher), row);
    }
  return [...found.values()];
};
/** 수업 이름의 낱말(「체육」)을 말한 다른 수업. 학년만 맞는 것은 고르지 않는다. */
const namedCourses = (courses, message, skip) =>
  courses.filter((course) => !skip.includes(course) && String(course.classTitle || "").split(/[^\p{L}\p{N}]+/u).some((word) => word.length >= 2 && !/^\d/.test(word) && message.includes(word))).slice(0, NAMED_COURSES);

const homeroomOf = async ({ academyId, seasonId, me, courses }) => {
  const rows = await Registration(academyId).find({ season: seasonId, role: "student", $or: [{ teacher: me }, { subTeacher: me }] }).select("user grade group").lean();
  if (!rows.length) return null;
  const taken = await Enrollment(academyId).find({ syllabus: { $in: courses.map((one) => one._id) }, student: { $in: rows.map((one) => one.user) } }).select("syllabus").lean();
  const counts = new Map();
  for (const row of taken) counts.set(idOf(row.syllabus), (counts.get(idOf(row.syllabus)) || 0) + 1);
  const names = [...new Set(rows.map((one) => [one.grade, one.group].filter(Boolean).join(" ")))].filter(Boolean);
  return { name: names.join(", "), size: rows.length, courses: courses.filter((one) => counts.has(idOf(one))).map((course) => ({ course, count: counts.get(idOf(course)) })) };
};

/** 시간표를 맞춰 볼 말인가. 수업안을 써 달라는 말처럼 「수업」만 든 말에는 붙이지 않는다. */
export const needsSheet = (message, { now = new Date(), zone } = {}) => {
  const today = kstToday(now, zone);
  const dated = mentionedDates(message, now, zone).some((t) => t >= today && t <= today + AHEAD_DAYS * DAY_MS); // 지난 날과 먼 날의 계획에는 이번 시간표가 근거가 아니다
  const lesson = message.includes(LESSON);
  // 「발표를 시험 들어가기 전에 다 할 수 있어?」: 내 수업 이름까지 나오면 남은 시간을 셈해 달라는 말이다
  const beforeExam = EXAM_RE.test(message) && message.includes(BEFORE);
  return { beforeExam, any: beforeExam || lesson || dated || message.includes(PERIOD) || message.includes(TIMETABLE), timely: message.includes(PERIOD) || message.includes(TIMETABLE) || asksRemaining(message) || (dated && (lesson || message.includes(MY_CLASS))) };
};

/** 이번 말에 붙일 시간표 한 장. 관련이 없거나 읽지 못하면 "". */
export const loadSchoolSheet = async (ctx, { message = "", history = [] } = {}) => {
  const seasonId = String(ctx?.seasonId || ctx?.season?._id || "");
  const me = idOf(ctx?.user);
  const now = ctx?.now ? new Date(ctx.now) : new Date();
  const need = needsSheet(message, { now, zone: ctx?.timeZone });
  if (!need.any || !ctx?.academyId || !ctx?.school?._id || !seasonId || !me) return "";
  try {
    const courses = await Syllabus(ctx.academyId).find({ season: seasonId, school: ctx.school._id }).select("classTitle time user teachers").sort({ classTitle: 1, _id: 1 }).limit(COURSES).lean();
    const said = history.filter((row) => row?.role === "user").map((row) => String(row.content || ""));
    const people = namedTeachers(courses, [...said, message].join("\n"), me);
    const called = namedTeachers(courses, message, me).length > 0;
    const mine = courses.filter((course) => teachesCourse(course, me));
    if (!need.timely && !called && !(need.beforeExam && namedCourses(mine, message, []).length)) return "";
    const today = kstToday(now, ctx.timeZone);
    const season = await Season(ctx.academyId).findById(seasonId).select("formTimetable period").lean();
    const end = Date.parse(String(season?.period?.end || "").slice(0, 10));
    const last = Math.max(today, Math.min(today + AHEAD_DAYS * DAY_MS, Number.isNaN(end) ? Infinity : end));
    const [events, homeroom] = await Promise.all([readSchoolEvents(ctx, today, last), message.includes(MY_CLASS) ? homeroomOf({ academyId: ctx.academyId, seasonId, me, courses }) : null]);
    return sheetText({
      today, last, now: minutes(wallParts(now, ctx).time), periods: periodsOf(formTimeRows(season?.formTimetable?.data || []), slotsOf(courses)), events, mine, people, homeroom,
      others: namedCourses(courses, message, [...mine, ...people.flatMap((one) => one.courses)]), at: ctx,
    });
  } catch (error) {
    logger.warn(`alter school sheet: ${error.message}`);
    return "";
  }
};

/** 모델에게 보일 덩이. 수업 이름과 행사 이름은 사람이 적은 글이라 자료로 싣는다. */
export const sheetBlock = (sheet) => (sheet ? dataBlock(SHEET_TAG, sheet) : "");
