/**
 * 측정용 가상 일정(2026-12-28). 하루 정리 문제는 시험 학교 달력에 넣어 둔 12월 18일 자료로 쟀는데, 날이 지나고 자료가 빠지자
 * 맞힐 수 없는 문제가 됐다(db41: 8문제 모두 실패). 다가오는 수요일을 기준으로 일정을 짓고, 문제의 날짜도 여기서 채운다.
 * 도구는 진짜 것을 그대로 쓴다. 바뀌는 것은 일정·리마인더·할 일·마감을 읽는 곳뿐이다.
 */
import { addDays, dayKey, wallToUtc, weekdayOf } from "../../../core/time.js";

const WEEKDAYS = "일월화수목금토";
const WEDNESDAY = 3;
const MIN_AHEAD = 2;

const spoken = (day) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일`;
const withWeekday = (day) => `${spoken(day)} ${WEEKDAYS[weekdayOf(day)]}요일`;

/** 오늘에서 이틀 넘게 남은 첫 수요일. */
export const nextWorkday = (now) => {
  let day = addDays(dayKey(now), MIN_AHEAD);
  while (weekdayOf(day) !== WEDNESDAY) day = addDays(day, 1);
  return day;
};

export const workday = (now = new Date()) => {
  const day = nextWorkday(now);
  const before = addDays(day, -1);
  const after = addDays(day, 1);
  const exam = addDays(day, 5);
  const event = (title, date, from, to, more = {}) => ({ _id: `${date}${from}`, title, start: wallToUtc(date, from), end: wallToUtc(date, to), isAllDay: false, ...more });
  const lesson = (date) => event("과학 탐구", date, "09:50", "10:35", { sourceType: "syllabus" });
  const personal = [
    event("방과후 계획 회의", before, "15:00", "16:00"),
    lesson(day),
    event("학부모 상담", day, "13:10", "13:50"),
    event("진로 협의회", day, "13:30", "14:30"),
    lesson(after),
    lesson(exam),
  ];
  const examDays = [0, 1, 2].map((n) => addDays(exam, n));
  const school = [
    event("교무 회의", before, "15:00", "16:00"),
    event("학년 협의", day, "16:00", "17:00"),
    { _id: "exam", title: "2학기 기말고사 주간", start: wallToUtc(examDays[0], "00:00"), end: wallToUtc(examDays[2], "23:59"), isAllDay: true },
  ];
  const reminder = { _id: "c".repeat(24), title: "과학실 시약 점검", reminderTime: wallToUtc(day, "08:20") };
  const closeAt = wallToUtc(day, "17:00");
  const within = (rows) => async (_academyId, _owner, start, end, { title = "" } = {}) =>
    rows.filter((row) => row.start <= end && row.end >= start && row.title.includes(title));
  const inRange = (at, { rangeStart, rangeEnd }) => at >= rangeStart && at <= rangeEnd;
  const none = async () => [];
  return {
    context: { pageType: "calendar" },
    words: { day: withWeekday(day), before: withWeekday(before), after: withWeekday(after), exam: withWeekday(exam), date: String(Number(day.slice(8, 10))) },
    deps: {
      calendar: { listPersonalEvents: within(personal), listSchoolEvents: within(school) },
      getSchoolTodosForUser: async () => ({ items: [] }),
      getCourseTodosForUser: async () => ({ items: [] }),
      listOpenReminders: async () => [reminder],
      listDoneReminders: none,
      loadReminders: async (_ctx, range) => (inRange(reminder.reminderTime, range) ? [{ title: reminder.title, at: `${day} 08:20`, day, overdue: false }] : []),
      loadUnreadChats: none,
      loadUncheckedNotices: none,
      loadClosingActivities: async (_ctx, range) =>
        inRange(closeAt, range) ? [{ title: "탐구 보고서", board: "과학 탐구", closeDay: day, closeTime: "17:00", total: 0, missing: 0, draft: true }] : [],
      loadWorkday: async () => null,
    },
  };
};
