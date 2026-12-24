/**
 * 「시간대를 저장하지 않은 학원은 전과 같다」를 고정하는 입력과 계산.
 * 이 파일의 계산을 시간대 작업 전 코드(399 @ 92cb6c17)에서 돌린 결과가 screenTimeBaseline.json이다.
 * Intl이 만드는 글(월·요일 이름)은 실행 환경마다 다를 수 있어 여기 넣지 않는다 — 그쪽은 시험이 옛 식과 바로 견준다.
 */
import { Calendar, DateItem } from "components/calendarV2/calendarData";
import { agendaTimeLabel, buildAgenda } from "components/calendarV2/calendarAgenda";
import { toBuilderDatetimeLocal, toLocalDatetimeString } from "utils/activityDraft";
import { formatEventTime, formatNotificationTime, formatTimeUntil } from "utils/notificationFormat";


/** 날짜 경계·연말·뉴욕 서머타임 전환(3/8, 11/1) 둘레의 순간들 */
export const INSTANTS = [
  "2026-12-21T00:00:00.000Z",
  "2026-12-20T15:00:00.000Z",
  "2026-12-21T04:59:00.000Z",
  "2026-12-21T05:00:00.000Z",
  "2026-12-21T14:59:59.000Z",
  "2026-12-21T15:00:00.000Z",
  "2026-12-30T09:00:00.000Z",
  "2026-12-31T23:30:00.000Z",
  "2027-01-01T00:00:00.000Z",
  "2026-03-08T06:30:00.000Z",
  "2026-03-08T07:30:00.000Z",
  "2026-11-01T05:30:00.000Z",
  "2026-11-01T06:30:00.000Z",
  "2026-06-15T03:05:00.000Z",
  "2026-06-15T12:00:00.000Z",
  "2026-06-15T16:45:00.000Z",
];

export const DATE_TEXTS = ["2026-01-01", "2026-03-08", "2026-11-01", "2026-12-21", "2026-12-31"];

/** 서버가 주는 일정 꼴. 종일·반복 종료일은 UTC 0시 정각이다. */
export const RAW_EVENTS = [
  { _id: "allday1", title: "종일 하루", start: "2026-12-21T00:00:00.000Z", end: "2026-12-21T00:00:00.000Z", isAllDay: true, scope: "school" },
  { _id: "allday3", title: "종일 사흘", start: "2026-12-22T00:00:00.000Z", end: "2026-12-24T00:00:00.000Z", isAllDay: true, scope: "school" },
  { _id: "timed", title: "서울 오전 10시", start: "2026-12-21T01:00:00.000Z", end: "2026-12-21T02:30:00.000Z", isAllDay: false, scope: "personal" },
  { _id: "late", title: "서울 밤 11시", start: "2026-12-22T14:00:00.000Z", end: "2026-12-22T14:50:00.000Z", isAllDay: false, scope: "personal" },
  { _id: "early", title: "서울 새벽 1시", start: "2026-12-22T16:00:00.000Z", end: "2026-12-22T17:00:00.000Z", isAllDay: false, scope: "personal" },
  { _id: "camp", title: "이틀 시간 일정", start: "2026-12-24T00:00:00.000Z", end: "2026-12-25T08:00:00.000Z", isAllDay: false, scope: "school" },
  {
    _id: "rec-1", title: "반복 종일", start: "2026-12-28T00:00:00.000Z", end: "2026-12-28T00:00:00.000Z", isAllDay: true, scope: "school",
    isRecurrenceInstance: true, recurrenceParentId: "rec", recurrence: { type: "daily", endDate: "2026-12-30T00:00:00.000Z", days: [] },
  },
  {
    _id: "rec-2", title: "반복 종일", start: "2026-12-29T00:00:00.000Z", end: "2026-12-29T00:00:00.000Z", isAllDay: true, scope: "school",
    isRecurrenceInstance: true, recurrenceParentId: "rec", recurrence: { type: "daily", endDate: "2026-12-30T00:00:00.000Z", days: [] },
  },
  { _id: "lesson", title: "수업", start: "2026-12-23T00:30:00.000Z", end: "2026-12-23T01:20:00.000Z", isAllDay: false, scope: "personal", sourceType: "enrollment", description: "강의실: 201" },
];

const AGENDA_NOWS = ["2026-12-21T03:00:00.000Z", "2026-12-21T20:00:00.000Z", "2026-12-26T16:00:00.000Z"];

const dump = (value: unknown) => JSON.parse(JSON.stringify(value));

/** 일정 격자: 날짜 칸마다 들어간 일정(칸의 글자까지) */
const grid = () => {
  const calendar = new Calendar({ startDate: "2026-12-13T00:00:00.000Z", endDate: "2027-01-09T00:00:00.000Z" });
  calendar.addCustomEvents(RAW_EVENTS.filter((event) => event.scope === "school"), "schoolCalendar");
  calendar.addCustomEvents(RAW_EVENTS.filter((event) => event.scope === "personal"), "personalCalendar");
  calendar.mergeConsecutiveRecurrenceInstances();
  return dump(Array.from(calendar._eventMap).filter(([, events]) => events.length > 0));
};

const dateItems = () => ({
  ofInstant: INSTANTS.map((iso) => {
    const item = new DateItem({ date: new Date(iso) });
    return [item.text, item.weekday(), item.getDateItemAfter(1).text, item.getDateItemBefore(1).text];
  }),
  ofText: DATE_TEXTS.map((text) => {
    const item = new DateItem({ text });
    return [item.text, item.weekday(), item.getDayString()];
  }),
  monthGrid: [[2026, 12], [2026, 3], [2026, 11], [2027, 1]].map(([yyyy, mm]) => {
    const calendar = new Calendar({ startDate: `${yyyy - 1}-12-01T00:00:00.000Z`, endDate: `${yyyy + 1}-01-31T00:00:00.000Z` });
    const keys = Array.from(calendar.getFullMonthlyEventMap(new DateItem({ fields: { yyyy, mm, dd: 1 } })).keys());
    return [keys[0], keys[keys.length - 1], keys.length];
  }),
  between: new DateItem({ fields: { yyyy: 2026, mm: 3, dd: 6 } })
    .getDateItemsBetween(new DateItem({ fields: { yyyy: 2026, mm: 3, dd: 10 } }))
    .map((item) => item.text),
});

const agendas = () =>
  AGENDA_NOWS.map((now) => {
    const agenda = buildAgenda(RAW_EVENTS, new Date(now), 5);
    return {
      todayCount: agenda.todayCount,
      remainingThisWeek: agenda.remainingThisWeek,
      upcoming: agenda.upcoming.map((item) => [item.title, item.start.toISOString(), item.end.toISOString(), agendaTimeLabel(item)]),
    };
  });

/** 「지금」에 기대는 함수를 부를 때 세워 두는 시계: 모든 순간보다 앞·뒤 */
const BEFORE_ALL = "2026-01-01T00:00:00.000Z";
const AFTER_ALL = "2027-06-01T00:00:00.000Z";

/** 시계 글(오전·오후는 사전). jest 가짜 시계가 켜져 있어야 한다. */
const clocks = () =>
  INSTANTS.map((iso) => {
    jest.setSystemTime(new Date(BEFORE_ALL));
    const until = formatTimeUntil(iso);
    jest.setSystemTime(new Date(AFTER_ALL));
    return [formatEventTime(iso), until, formatNotificationTime(iso)];
  });

const datetimeLocal = () => INSTANTS.map((iso) => [toLocalDatetimeString(new Date(iso)), toBuilderDatetimeLocal(iso)]);

export const screenTimeOutputs = () => ({
  grid: grid(),
  dateItems: dump(dateItems()),
  agendas: dump(agendas()),
  clocks: clocks(),
  datetimeLocal: datetimeLocal(),
});
