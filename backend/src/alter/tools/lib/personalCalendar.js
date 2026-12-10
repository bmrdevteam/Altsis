/**
 * 본인 개인 일정을 기간으로 읽는다. 다른 사람 일정과 학교 일정은 넣지 않는다.
 */

import { CalendarEvent } from "../../../models/index.js";
import { expandSchoolEvent } from "./schoolCalendar.js";

const MAX_EVENTS = 40;

export const listPersonalCalendarEvents = async (academyId, userId, queryStart, queryEnd) => {
  if (!academyId || !userId) return [];
  const events = await CalendarEvent(academyId)
    .find({
      scope: "personal",
      user: userId,
      dismissed: { $ne: true },
      start: { $lte: queryEnd },
      $or: [
        { "recurrence.type": { $in: ["none", null] }, end: { $gte: queryStart } },
        { "recurrence.type": { $nin: ["none", null] }, "recurrence.endDate": { $gte: queryStart } },
        { "recurrence.type": { $nin: ["none", null] }, "recurrence.endDate": null },
      ],
    })
    .sort({ start: 1 })
    .limit(80)
    .lean();
  const expanded = [];
  for (const event of events || []) {
    expanded.push(...expandSchoolEvent(event, queryStart, queryEnd));
    if (expanded.length >= MAX_EVENTS) break;
  }
  return expanded.sort((a, b) => a.start - b.start).slice(0, MAX_EVENTS);
};
