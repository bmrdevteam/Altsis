/**
 * School-scoped calendar rows in a date range. Personal events stay out.
 */

import { CalendarEvent } from "../../../models/index.js";
import { recurrenceSpans } from "../../../utils/calendarRecurrence.js";

const MAX_EVENTS = 40;

/**
 * 반복이 아니면 그대로, 반복이면 기간 안 회차로 펼친다(상한 있음).
 * 화면 API와 같은 함수(utils/calendarRecurrence.js)를 써서 "매주 월·수"처럼 요일이 여럿인 반복도 화면과 같게 펼친다.
 */
export const expandSchoolEvent = (event, queryStart, queryEnd) =>
  recurrenceSpans(event, queryStart, queryEnd, { max: MAX_EVENTS }).map(({ start, end }) => ({ ...event, start, end }));

export const listSchoolCalendarEvents = async (academyId, schoolId, queryStart, queryEnd) => {
  if (!academyId || !schoolId) return [];
  const events = await CalendarEvent(academyId)
    .find({
      scope: "school",
      school: schoolId,
      dismissed: { $ne: true },
      $or: [
        {
          $or: [{ "recurrence.type": "none" }, { "recurrence.type": { $exists: false } }],
          start: { $lte: queryEnd },
          end: { $gte: queryStart },
        },
        {
          "recurrence.type": { $nin: ["none", null] },
          start: { $lte: queryEnd },
          "recurrence.endDate": { $gte: queryStart },
        },
        {
          "recurrence.type": { $nin: ["none", null] },
          start: { $lte: queryEnd },
          "recurrence.endDate": null,
        },
      ],
    })
    .limit(80)
    .lean();
  const expanded = [];
  for (const event of events || []) {
    expanded.push(...expandSchoolEvent(event, queryStart, queryEnd));
    if (expanded.length >= MAX_EVENTS) break;
  }
  return expanded.slice(0, MAX_EVENTS);
};
