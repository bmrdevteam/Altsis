/** 일정 창의 값을 서버에 보내는 모양으로 바꾼다. 새 일정과 고치기가 같은 셈을 쓴다. */
import { wallInstant } from "./calendarTime";
import { EventFormData } from "./view/EventFormPopup/Index";

const instantOf = (date: string, time: string, isAllDay: boolean) =>
  (isAllDay ? new Date(date) : wallInstant(date, time)).toISOString();

/** 어느 일정에나 있는 값 */
const basicFields = (form: EventFormData) => ({
  title: form.title,
  description: form.description,
  start: instantOf(form.startDate, form.startTime, form.isAllDay),
  end: instantOf(form.endDate, form.endTime, form.isAllDay),
  isAllDay: form.isAllDay,
  scope: form.scope,
  // 기본 캘린더는 null로 보낸다. 빼고 보내면 서버가 「그대로 두기」로 읽어 기본 캘린더로 옮겨지지 않는다
  calendarId: form.calendarId || null,
  color: form.color,
  reminder: form.reminder,
  scheduleStart: form.scheduleStart,
  notifySchool: form.notifySchool,
});

/** 일정 한 건, 또는 반복 전체 */
export const wholeEventPayload = (form: EventFormData) => ({
  ...basicFields(form),
  recurrence: {
    type: form.recurrenceType,
    endDate:
      form.recurrenceType !== "none" && form.recurrenceEndDate
        ? new Date(form.recurrenceEndDate).toISOString()
        : undefined,
    days: form.recurrenceType === "weekly" ? form.daysOfWeek : undefined,
  },
});

/** 반복 일정의 한 회차만 고칠 때. 서버가 그 회차를 반복에서 빼고 일정 한 건으로 둔다(#762). */
export const occurrencePayload = (form: EventFormData, occurrence: string) => ({
  applyTo: "this" as const,
  occurrence,
  ...basicFields(form),
});
