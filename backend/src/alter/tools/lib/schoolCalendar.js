/**
 * School-scoped calendar rows in a date range. Personal events stay out.
 */

import { CalendarEvent } from "../../../models/index.js";
import { recurrenceSpans } from "../../../utils/calendarRecurrence.js";

const MAX_EVENTS = 40;
const SCAN = 80;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 제목으로 좁히는 조건. 띄어쓰기는 있어도 없어도 맞고, 대소문자는 가리지 않는다. 제목이 없으면 빈 조건. */
export const titleFilter = (title) => {
  const chars = [...String(title || "").replace(/\s+/g, "")].slice(0, 80);
  if (!chars.length) return {};
  return { title: { $regex: chars.map(escapeRegex).join("\\s*"), $options: "i" } };
};

/** 상한에서 끊긴 목록이면 배열에 truncated=true를 단다. 읽는 도구가 「없다」 대신 범위를 좁히라고 말하게 한다. */
export const markTruncated = (rows, truncated) => (truncated ? Object.assign(rows, { truncated: true }) : rows);

/**
 * 반복이 아니면 그대로, 반복이면 기간 안 회차로 펼친다(상한 있음).
 * 화면 API와 같은 함수(utils/calendarRecurrence.js)를 써서 "매주 월·수"처럼 요일이 여럿인 반복도 화면과 같게 펼친다.
 */
export const expandSchoolEvent = (event, queryStart, queryEnd, timeZone) =>
  recurrenceSpans(event, queryStart, queryEnd, { max: MAX_EVENTS, zone: timeZone }).map(({ start, end }) => ({ ...event, start, end }));

export const listSchoolCalendarEvents = async (academyId, schoolId, queryStart, queryEnd, { title, timeZone } = {}) => {
  if (!academyId || !schoolId) return [];
  const events = await CalendarEvent(academyId)
    .find({
      ...titleFilter(title),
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
    .sort({ start: 1 })
    .limit(SCAN)
    .lean();
  const expanded = [];
  for (const event of events || []) {
    expanded.push(...expandSchoolEvent(event, queryStart, queryEnd, timeZone));
    if (expanded.length > MAX_EVENTS) break;
  }
  return markTruncated(expanded.slice(0, MAX_EVENTS), expanded.length > MAX_EVENTS || (events || []).length >= SCAN);
};
