/**
 * Alter 일정 쓰기 도구의 권한 판정. 캘린더 화면 API(controllers/calendarEvents.js)와 같은 규칙을 쓴다:
 *  - 개인 일정은 본인 것만. 수업·메모에서 동기화된 일정은 화면에서만 다룬다(동기화가 되살리거나 원본 메모가 있음).
 *  - 학교 일정은 그 학교 관리자만(utils/calendarAuth.js canManageSchoolCalendar). Alter는 지금 학교의 일정만 다룬다.
 * 저장은 화면 컨트롤러를 같은 사용자로 불러 하므로 컨트롤러가 한 번 더 막는다. 여기서는 카드를 만들기 전에 거른다.
 */

import { canManageSchoolCalendar } from "../../utils/calendarAuth.js";

/** 이 사용자가 이 학교 일정을 넣고 고치고 지울 수 있는지. */
export const canWriteSchoolCalendar = (user, schoolId) => !!user && !!schoolId && canManageSchoolCalendar(user, schoolId);

const isManual = (event) => !event?.sourceType || event.sourceType === "manual";

/**
 * Alter가 고치거나 지울 수 있는 일정인지.
 * @returns {"personal"|"school"|null} 어떤 범위로 다루는지. 못 다루면 null.
 */
export const writableEventScope = (event, user, schoolId) => {
  if (!event || event.dismissed === true || !isManual(event)) return null;
  if (event.scope === "personal") return String(event.user) === String(user?._id) ? "personal" : null;
  if (event.scope === "school") {
    if (schoolId && String(event.school) !== String(schoolId)) return null;
    return canWriteSchoolCalendar(user, event.school) ? "school" : null;
  }
  return null;
};
