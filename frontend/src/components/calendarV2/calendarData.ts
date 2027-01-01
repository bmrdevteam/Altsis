import { WEEKDAY_LETTERS, blockWeekday } from "utils/weekday";
import { addDays, dayKey } from "i18n/schoolTime";
import { instantClock } from "./calendarTime";
import { DateItem, DayList, TDay } from "./dateItem";

export { DateItem, DayList };
export type { TDay };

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
  sourceType?: "manual" | "enrollment" | "syllabus" | "memo" | "altForm";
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
  /** 띠가 시작하는 칸의 일정 */
  event: EventItem;
  startCol: number;
  endCol: number;
  lane: number;
  /** 이 줄보다 앞에서 시작한 일정(왼쪽이 이어짐) */
  isContinued: boolean;
  /** 이 줄 뒤로도 이어지는 일정(오른쪽이 이어짐) */
  isContinuing: boolean;
}

export const isMultiDay = (event: EventItem) => !!event.duration && event.duration > 1;

/**
 * 한 줄(주 보기의 한 주, 월 보기의 한 줄)에 그릴 여러 날 일정의 띠. filterFn이 하루짜리도 받으면 같은 줄에 함께 놓는다.
 * 일정의 첫날이 아니라 이 줄에서 처음 보이는 날부터 그린다. 첫날에서만 그리면 앞 주에 시작한 일정과
 * 숨긴 요일에 시작한 일정이 통째로 사라진다.
 * @param dateKeys 보이는 날짜(차례대로, 숨긴 요일은 빠져 있을 수 있다)
 * @returns colLanes는 날짜마다 띠가 차지한 줄 수(그 아래에 나머지 일정을 놓는다), maxLanes는 그중 가장 큰 수
 */
export function computeSpanningEvents(
  dateKeys: string[],
  eventMap: Map<string, EventItem[]>,
  filterFn: (event: EventItem) => boolean = isMultiDay
): { spans: SpanningEvent[]; maxLanes: number; colLanes: number[] } {
  const spans: SpanningEvent[] = [];
  const drawn = new Set<string>();

  for (let col = 0; col < dateKeys.length; col++) {
    const dateText = dateKeys[col];
    const events = eventMap.get(dateText) ?? [];

    for (const event of events) {
      if (!filterFn(event)) continue;
      if (!isMultiDay(event)) {
        spans.push({ event, startCol: col, endCol: col, lane: 0, isContinued: false, isContinuing: false });
        continue;
      }

      const firstDay = addDays(dateText, 1 - event.sequence) ?? dateText;
      const lastDay = addDays(firstDay, event.duration! - 1) ?? dateText;
      const spanKey = `${event.id}|${firstDay}`;
      if (drawn.has(spanKey)) continue;
      drawn.add(spanKey);

      let endCol = col;
      while (endCol + 1 < dateKeys.length && dateKeys[endCol + 1] <= lastDay) endCol++;

      spans.push({
        event,
        startCol: col,
        endCol,
        lane: 0,
        isContinued: event.sequence > 1,
        isContinuing: dateKeys[endCol] < lastDay,
      });
    }
  }

  // 시작일 순(같은 날이면 긴 것부터)으로 비어 있는 가장 위 줄에 놓는다
  spans.sort((a, b) => a.startCol - b.startCol || b.endCol - a.endCol);

  const laneEnds: number[] = [];
  const colLanes = dateKeys.map(() => 0);
  for (const span of spans) {
    const free = laneEnds.findIndex((end) => end < span.startCol);
    span.lane = free < 0 ? laneEnds.length : free;
    laneEnds[span.lane] = span.endCol;
    for (let col = span.startCol; col <= span.endCol; col++) colLanes[col] = Math.max(colLanes[col], span.lane + 1);
  }

  return { spans, maxLanes: laneEnds.length, colLanes };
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
        const weekday = blockWeekday(course.time[idx]);
        if (weekday === null) continue;
        map.get(WEEKDAY_LETTERS[weekday])?.push({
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
