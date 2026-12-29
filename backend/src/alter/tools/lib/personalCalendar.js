/**
 * 본인 개인 일정을 기간으로 읽는다. 다른 사람 일정과 학교 일정은 넣지 않는다.
 */

import { CalendarEvent } from "../../../models/index.js";
import { expandSchoolEvent, markTruncated, titleFilter } from "./schoolCalendar.js";
import { listTimetableClasses } from "./myClasses.js";

const MAX_EVENTS = 40;
const SCAN = 80;

/**
 * title을 주면 그 제목(띄어쓰기·대소문자 무시, 일부도 됨)의 일정만 읽는다.
 * 앞 40건에서 끊기면 돌려준 배열에 truncated=true를 단다(#802: 12월 일정이 많아 13일 일정이 잘렸는데 "목록에 없다"고 답함).
 * seasonId를 주면 그 학기 수업 시간표에서 캘린더에 복사되지 않은 수업 회차를 함께 넣는다(tools/lib/myClasses.js).
 */
export const listPersonalCalendarEvents = async (academyId, userId, queryStart, queryEnd, { title, seasonId, timeZone } = {}) => {
  if (!academyId || !userId) return [];
  const events = await CalendarEvent(academyId)
    .find({
      ...titleFilter(title),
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
    .limit(SCAN)
    .lean();
  const classes = seasonId
    ? await listTimetableClasses(academyId, userId, seasonId, queryStart, queryEnd, { title, at: timeZone }).catch(() => [])
    : [];
  const expanded = [...classes];
  for (const event of events || []) {
    expanded.push(...expandSchoolEvent(event, queryStart, queryEnd, timeZone));
    if (expanded.length > MAX_EVENTS + classes.length) break;
  }
  const sorted = expanded.sort((a, b) => a.start - b.start);
  return markTruncated(sorted.slice(0, MAX_EVENTS), sorted.length > MAX_EVENTS || (events || []).length >= SCAN);
};
