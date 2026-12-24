import { formatLongDay } from "i18n/format";
import { dayKey } from "i18n/schoolTime";
import { allDayKey, dayStartInstant, instantClock, instantDayKey, textDayKey, todayKey } from "./calendarTime";
export type TDay = "일" | "월" | "화" | "수" | "목" | "금" | "토";
export const DayList: TDay[] = ["일", "월", "화", "수", "목", "금", "토"];

export type Type = "custom" | "course";
export type FromCustom = "schoolCalendar" | "personalCalendar";
export type FromCourse = "enrollments" | "mentorings";

export type From = FromCustom | FromCourse;

export type TRawCalendar = {
  type: Type;
  from: From;
  courses?: any[];
  events?: any[];
};

export type TRawCustomCalendar = TRawCalendar & {
  type: "custom";
  from: FromCustom;
  events: any[];
};

export type TRawCourseCalendar = TRawCalendar & {
  type: "course";
  from: FromCourse;
  courses: any[];
};

const DAY_MS = 1000 * 60 * 60 * 24;

/**
 * 달력의 하루(연·월·일). 시간대가 없다 — 순간이나 글에서 만들 때만 화면 시각으로 읽는다(calendarTime.ts).
 * 날짜 셈(며칠 뒤, 요일)은 UTC 칸으로 해서 브라우저 시간대와 상관없다.
 */
export class DateItem {
  public yyyy: number;
  public mm: number;
  public dd: number;
  public text: string;

  /**
   * date: 순간 → 그 순간의 화면 날짜. allDay: Date에 담긴 날짜(종일 일정). fields: 연·월·일(넘치면 넘겨 센다).
   * text: 화면이 만든 날짜 글. 아무것도 없으면 오늘.
   */
  constructor(props: {
    date?: Date;
    allDay?: Date;
    fields?: { yyyy: number; mm: number; dd: number };
    text?: string;
  }) {
    const fields = props.fields ?? keyFields(dayKeyOf(props));
    const day = new Date(Date.UTC(fields.yyyy, fields.mm - 1, fields.dd));

    this.yyyy = day.getUTCFullYear();
    this.mm = day.getUTCMonth() + 1;
    this.dd = day.getUTCDate();

    this.text =
      this.yyyy +
      "-" +
      (this.mm >= 10 ? this.mm : "0" + this.mm) +
      "-" +
      (this.dd >= 10 ? this.dd : "0" + this.dd);
  }

  /** 날짜를 하루 단위 수로(날짜 사이의 차를 셀 때) */
  private dayNumber() {
    return Date.UTC(this.yyyy, this.mm - 1, this.dd) / DAY_MS;
  }

  /** 요일 0(일)~6(토) */
  weekday() {
    return new Date(Date.UTC(this.yyyy, this.mm - 1, this.dd)).getUTCDay();
  }

  getDayString() {
    return DayList[this.weekday()];
  }

  getDaysBetween(dateItem: DateItem) {
    return Math.abs(this.dayNumber() - dateItem.dayNumber());
  }

  getDateItemsBetween(_dateItem: DateItem) {
    const dateItems: DateItem[] = [];
    for (
      let dateItem: DateItem = this.getDateItemAfter(0);
      dateItem.text <= _dateItem.text;
      dateItem = dateItem.getDateItemAfter(1)
    ) {
      dateItems.push(dateItem);
    }
    return dateItems;
  }

  getDateItemAfter(days: number) {
    return new DateItem({ fields: { yyyy: this.yyyy, mm: this.mm, dd: this.dd + days } });
  }

  getDateItemBefore(days: number) {
    return this.getDateItemAfter(-days);
  }

  /** 이 날이 화면 시각으로 시작하는 순간 */
  startInstant() {
    return dayStartInstant(this.text);
  }

  /** 날짜 글. 화면 언어를 따른다(한국어: 「2026년 12월 23일 수요일」). */
  formatText(opts: 1 | 2 | 3 | 4) {
    return formatLongDay(
      { year: this.yyyy, month: this.mm, day: this.dd },
      (["y", "ym", "ymd", "ymdw"] as const)[opts - 1]
    );
  }
}

const dayKeyOf = (props: { date?: Date; allDay?: Date; text?: string }) => {
  if (props.date) return instantDayKey(props.date);
  if (props.allDay) return allDayKey(props.allDay);
  if (props.text) return textDayKey(props.text);
  return todayKey();
};

const keyFields = (dayKey: string) => {
  const [yyyy, mm, dd] = dayKey.split("-").map(Number);
  return { yyyy, mm, dd };
};

const getHHMM = (dateStr: string) => instantClock(dateStr);

export const DEFAULT_CATEGORY_COLORS: Record<string, string> = {
  schoolCalendar: "#b7c6dd",
  personalCalendar: "#4285f4",
  enrollments: "#84b1ed",
  mentorings: "#34a853",
  memos: "#ff9800",
};

export function resolveEventColor(
  event: EventItem,
  customCategoryColors?: Record<string, string>
): string {
  return (
    event.color ||
    customCategoryColors?.[event.from] ||
    DEFAULT_CATEGORY_COLORS[event.from] ||
    "#4285f4"
  );
}

export class EventItem {
  type: "custom" | "course" = "custom";
  from: From = "schoolCalendar";
  eventId?: string; // CalendarEvent._id for CRUD
  calendarTitle: string = "";
  id: string = ""; // course -> enrollment._id or syllabus._id
  title: string = "";
  isAllday: boolean = true;
  startTimeText: string = "";
  endTimeText: string = "";
  duration?: number = 1;
  sequence: number = 1;
  // 일정 전체의 시작·끝(종일은 "YYYY-MM-DD", 시간 일정은 "YYYY-MM-DD HH:mm")과 종일 여부.
  // 여러 날 일정은 날마다 칸(startTimeText·endTimeText)으로 나뉘는데, 팝업과 수정 폼이 그 칸을 일정 전체로 읽어
  // 3일 종일 일정을 첫날에서 열면 "12-21 ~ 12-22"로 보였고, 그대로 저장하면 마지막 날이 잘렸다(#780).
  eventStartText?: string;
  eventEndText?: string;
  eventIsAllday?: boolean;

  // custom event fields
  description?: string;
  location?: string;
  color?: string;
  scope?: "school" | "personal";
  userId?: string;
  isRecurrenceInstance?: boolean;
  recurrenceParentId?: string;
  // 반복 회차의 시작 시각(ISO). '이 날짜만' 수정·삭제에 쓴다(#762).
  occurrenceStart?: string;

  // source tracking for synced events
  sourceType?: "manual" | "enrollment" | "syllabus" | "memo";
  sourceId?: string;
  syllabusId?: string;
  calendarId?: string;

  // recurrence metadata (for edit flow)
  recurrenceType?: "none" | "daily" | "weekly" | "monthly";
  recurrenceEndDate?: string;
  recurrenceDays?: number[];

  // reminder
  reminder?: {
    enabled: boolean;
    minutesBefore?: number;
    useDefault?: boolean;
  };
  scheduleStart?: {
    enabled: boolean;
  };
  notifySchool?: boolean;
}

export interface SpanningEvent {
  event: EventItem;
  startCol: number;
  endCol: number;
  lane: number;
}

export function computeSpanningEvents(
  dateKeys: string[],
  eventMap: Map<string, EventItem[]>,
  filterFn?: (event: EventItem) => boolean
): { spans: SpanningEvent[]; maxLanes: number } {
  const spans: SpanningEvent[] = [];

  for (let col = 0; col < dateKeys.length; col++) {
    const dateText = dateKeys[col];
    const events = eventMap.get(dateText) ?? [];

    for (const event of events) {
      if (filterFn && !filterFn(event)) continue;
      if (!event.duration || event.duration <= 1) continue;
      if (event.sequence !== 1) continue; // only process span starts

      const remainingDays = event.duration - event.sequence + 1;
      const endCol = Math.min(col + remainingDays - 1, dateKeys.length - 1);

      spans.push({ event, startCol: col, endCol, lane: 0 });
    }
  }

  // Sort: longer events first, then by startCol
  spans.sort(
    (a, b) =>
      b.endCol - b.startCol - (a.endCol - a.startCol) ||
      a.startCol - b.startCol
  );

  const laneEnds: number[] = [];
  for (const span of spans) {
    let assigned = false;
    for (let lane = 0; lane < laneEnds.length; lane++) {
      if (laneEnds[lane] < span.startCol) {
        span.lane = lane;
        laneEnds[lane] = span.endCol;
        assigned = true;
        break;
      }
    }
    if (!assigned) {
      span.lane = laneEnds.length;
      laneEnds.push(span.endCol);
    }
  }

  return { spans, maxLanes: laneEnds.length };
}

export class Calendar {
  public _eventMap: Map<string, EventItem[]> = new Map<string, EventItem[]>();

  constructor(
    props: { year: number } | { startDate: string; endDate: string }
  ) {
    let startDateItem: DateItem;
    let endDateItem: DateItem;

    if ("year" in props) {
      startDateItem = new DateItem({ text: `${props.year}-01-01` });
      endDateItem = new DateItem({ text: `${props.year}-12-31` });
    } else {
      startDateItem = new DateItem({
        text: props.startDate.split("T")[0],
      });
      endDateItem = new DateItem({ text: props.endDate.split("T")[0] });
    }

    for (
      let dateItem = startDateItem;
      dateItem.text <= endDateItem.text;
      dateItem = dateItem.getDateItemAfter(1)
    ) {
      this._eventMap.set(dateItem.text, []);
    }
  }

  addCustomEvents(events: any[], defaultFrom: FromCustom) {
    const type = "custom";

    for (const event of events) {
      // Determine the actual 'from' based on sourceType
      let from: From = defaultFrom;
      let calendarTitle =
        defaultFrom === "schoolCalendar" ? "학교 캘린더" : "개인 캘린더";

      if (event.sourceType === "enrollment") {
        from = "enrollments";
        calendarTitle = "수강 수업";
      } else if (event.sourceType === "syllabus") {
        from = "mentorings";
        calendarTitle = "담당 수업";
      } else if (event.sourceType === "memo") {
        from = "personalCalendar";
        calendarTitle = "메모";
      }

      const commonFields = {
        color: event.color,
        scope: event.scope,
        userId: event.user,
        isRecurrenceInstance: event.isRecurrenceInstance,
        recurrenceParentId: event.recurrenceParentId
          ? String(event.recurrenceParentId)
          : undefined,
        occurrenceStart: event.isRecurrenceInstance
          ? new Date(event.start).toISOString()
          : undefined,
        sourceType: event.sourceType || "manual",
        sourceId: event.sourceId,
        syllabusId: event.syllabusId ? String(event.syllabusId) : undefined,
        calendarId: event.calendarId,
        recurrenceType: event.recurrence?.type || "none",
        recurrenceEndDate: event.recurrence?.endDate
          ? dayKey(event.recurrence.endDate, "UTC")
          : undefined,
        recurrenceDays: event.recurrence?.days || [],
        reminder: event.reminder,
        scheduleStart: event.scheduleStart,
        notifySchool: event.notifySchool === true,
      };

      const startDate = new Date(event.start);
      const endDate = new Date(event.end);
      // 종일 일정은 Date에 담긴 날짜로, 시각이 있는 일정은 순간으로 읽는다.
      const startDateItem = new DateItem(event.isAllDay ? { allDay: startDate } : { date: startDate });
      const endDateItem = new DateItem(event.isAllDay ? { allDay: endDate } : { date: endDate });
      const startText = startDateItem.text;
      const endText = endDateItem.text;
      const whole = event.isAllDay
        ? { eventStartText: startText, eventEndText: endText, eventIsAllday: true }
        : {
            eventStartText: `${startText} ${getHHMM(event.start)}`,
            eventEndText: `${endText} ${getHHMM(event.end)}`,
            eventIsAllday: false,
          };

      if (event.isAllDay) {
        const dateItems = startDateItem.getDateItemsBetween(endDateItem);

        for (let i = 0; i < dateItems.length; i++) {
          this._eventMap.get(dateItems[i].text)?.push({
            type,
            from,
            eventId: event._id,
            calendarTitle,
            id: event._id,
            title: event.title,
            isAllday: true,
            startTimeText: dateItems[i].text,
            endTimeText:
              i < dateItems.length - 1
                ? dateItems[i + 1].text
                : dateItems[i].text,
            sequence: i + 1,
            duration: dateItems.length,
            description: event.description,
            ...commonFields,
            ...whole,
          });
        }
      } else {
        const dateItems = startDateItem.getDateItemsBetween(endDateItem);

        if (dateItems.length === 1) {
          this._eventMap.get(startDateItem.text)?.push({
            type,
            from,
            eventId: event._id,
            calendarTitle,
            id: event._id,
            title: event.title,
            isAllday: false,
            startTimeText:
              startDateItem.text + " " + getHHMM(event.start),
            endTimeText:
              startDateItem.text + " " + getHHMM(event.end),
            sequence: 1,
            duration: 1,
            description: event.description,
            location: event.sourceType === "enrollment" || event.sourceType === "syllabus"
              ? event.description?.replace("강의실: ", "")
              : undefined,
            ...commonFields,
            ...whole,
          });
        } else {
          for (let i = 0; i < dateItems.length; i++) {
            let startTimeText = "";
            let endTimeText = "";
            if (i === 0) {
              startTimeText =
                startDateItem.text + " " + getHHMM(event.start);
              endTimeText = dateItems[i + 1].text;
            } else if (i === dateItems.length - 1) {
              startTimeText = dateItems[i].text;
              endTimeText =
                dateItems[i].text + " " + getHHMM(event.end);
            } else {
              startTimeText = dateItems[i].text;
              endTimeText = dateItems[i + 1].text;
            }
            this._eventMap.get(dateItems[i].text)?.push({
              type,
              from,
              eventId: event._id,
              calendarTitle,
              id: event._id,
              title: event.title,
              isAllday: true,
              startTimeText,
              endTimeText,
              sequence: i + 1,
              duration: dateItems.length,
              description: event.description,
              ...commonFields,
            ...whole,
            });
          }
        }
      }
    }
  }

  /**
   * Merge consecutive recurrence instances into spanning events.
   * Sets duration/sequence so computeSpanningEvents renders them as bars.
   * Only all-day instances merge. A timed daily/weekday event (08:30–08:50 every weekday) stays one block per day;
   * merged, the weekly view drew it as one grey bar across five columns with no time (#711).
   */
  mergeConsecutiveRecurrenceInstances() {
    const groups = new Map<
      string,
      { date: string; event: EventItem }[]
    >();

    for (const [dateText, events] of Array.from(this._eventMap)) {
      for (const event of events) {
        if (event.isRecurrenceInstance && event.recurrenceParentId && event.isAllday) {
          if (!groups.has(event.recurrenceParentId)) {
            groups.set(event.recurrenceParentId, []);
          }
          groups.get(event.recurrenceParentId)!.push({ date: dateText, event });
        }
      }
    }

    for (const [, entries] of Array.from(groups)) {
      entries.sort(
        (a: { date: string; event: EventItem }, b: { date: string; event: EventItem }) =>
          a.date.localeCompare(b.date)
      );

      const sequences: (typeof entries)[] = [];
      let currentSeq: typeof entries = [entries[0]];

      for (let i = 1; i < entries.length; i++) {
        const prevDate = new Date(entries[i - 1].date);
        const currDate = new Date(entries[i].date);
        const diffDays = Math.round(
          (currDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24)
        );

        if (diffDays === 1) {
          currentSeq.push(entries[i]);
        } else {
          sequences.push(currentSeq);
          currentSeq = [entries[i]];
        }
      }
      sequences.push(currentSeq);

      for (const seq of sequences) {
        if (seq.length <= 1) continue;
        const totalDuration = seq.length;
        for (let i = 0; i < seq.length; i++) {
          seq[i].event.duration = totalDuration;
          seq[i].event.sequence = i + 1;
        }
      }
    }
  }

  addCourseEvents(
    from: FromCourse,
    registration: {
      year: string;
      term: string;
      period?: { start: string; end: string };
    },
    courses: any[]
  ) {
    if (!registration.period) return;

    const calendarTitle = `${registration.year} ${registration.term} ${
      from === "enrollments" ? "수업" : "멘토링 수업"
    }`;

    const map = new Map<
      TDay,
      {
        id: string;
        title: string;
        sequence: number;
        startHHMM: string;
        endHHMM: string;
        classroom: string;
        enrollmentId?: string;
        syllabusId?: string;
      }[]
    >();

    for (let day of DayList) {
      map.set(day, []);
    }

    for (let course of courses) {
      for (let idx = 0; idx < course.time.length; idx++) {
        map.get(course.time[idx].day)?.push({
          id: `${course._id}`,
          sequence: idx + 1,
          title: course.classTitle,
          startHHMM: course.time[idx].start,
          endHHMM: course.time[idx].end,
          classroom: course.classroom,
        });
      }
    }

    const startDate = new DateItem({
      text: registration.period.start,
    });
    const endDate = new DateItem({
      text: registration.period.end,
    });
    const dateItems = startDate.getDateItemsBetween(endDate);

    for (let dateItem of dateItems) {
      for (let enrollment of map.get(dateItem.getDayString()) ?? []) {
        this._eventMap.get(dateItem.text)?.push({
          ...enrollment,
          type: "course",
          from,
          calendarTitle,
          isAllday: false,
          startTimeText: dateItem.text + " " + enrollment.startHHMM,
          endTimeText: dateItem.text + " " + enrollment.endHHMM,
          location: enrollment.classroom,
        });
      }
    }
  }

  getEventMap = (
    startDateItem: DateItem,
    endDateItem: DateItem,
    opts: { from?: string[] } = {}
  ) => {
    const map = new Map<string, EventItem[]>();

    const dateItems = startDateItem.getDateItemsBetween(endDateItem);

    if (opts.from) {
      for (let dateItem of dateItems) {
        const items = this._eventMap.get(dateItem.text) ?? [];
        map.set(
          dateItem.text,
          items.filter((item) => opts.from?.includes(item.from))
        );
      }
    } else {
      for (let dateItem of dateItems) {
        const items = this._eventMap.get(dateItem.text) ?? [];
        map.set(dateItem.text, items);
      }
    }

    return map;
  };

  getFullMonthlyEventMap = (dateItem: DateItem) => {
    const startDateItem = dateItem.getDateItemBefore(dateItem.weekday());

    const _endDateItem = new DateItem({
      fields: {
        yyyy: dateItem.yyyy,
        mm: dateItem.mm + 1,
        dd: 0,
      },
    });
    const endDateItem = _endDateItem.getDateItemAfter(
      6 - _endDateItem.weekday()
    );

    return this.getEventMap(startDateItem, endDateItem);
  };
}
