/**
 * 일정이 놓이는 곳(학교 일정인지 개인 일정인지, 어느 사용자 캘린더인지)을 한곳에서 정한다.
 *
 * 화면은 캘린더 하나를 고르지만 일정에는 scope와 calendarId가 따로 저장된다. 둘을 따로 고치면
 * 「학교 캘린더에 든 개인 일정」처럼 어긋나, 옮긴 줄 안 일정이 모두에게 보이거나 아무에게도 안 보인다.
 * 그래서 캘린더를 골랐으면 scope는 늘 그 캘린더를 따른다.
 */
import mongoose from "mongoose";
import { CalendarEvent, UserCalendar } from "../models/index.js";
import { FIELD_INVALID, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { canAssignEventToCalendar, canManageSchoolCalendar } from "../utils/calendarAuth.js";
import { isSyncedEvent } from "./calendarOccurrence.js";

const SCOPES = ["school", "personal"];

const deny = (status, message) => ({ ok: false, status, message });

/**
 * 이 사람이 일정을 붙일 수 있는 캘린더인지. 학교 캘린더는 관리자만, 개인 캘린더는 주인만.
 * @param {object} user req.user
 * @param {unknown} calendarId 비어 있으면 기본 캘린더라 확인할 것이 없다
 * @returns {Promise<{ ok: true, calendar?: object } | { ok: false, status: number, message: string }>}
 */
const assignableCalendar = async (user, calendarId) => {
  if (!calendarId) return { ok: true };
  if (!mongoose.Types.ObjectId.isValid(calendarId)) return deny(400, FIELD_INVALID("calendarId"));
  const calendar = await UserCalendar(user.academyId).findById(calendarId);
  if (!calendar) return deny(404, __NOT_FOUND("userCalendar"));
  if (!canAssignEventToCalendar(user, calendar)) return deny(403, PERMISSION_DENIED);
  return { ok: true, calendar };
};

/** 고치는 요청이 고른 캘린더. 이미 든 캘린더가 지워진 것이면 그대로 둘 수 있다(제목만 고칠 때 막히지 않게). */
const requestedCalendar = async (user, event, calendarId) => {
  const found = await assignableCalendar(user, calendarId);
  const isKept = String(calendarId) === String(event.calendarId ?? "");
  return !found.ok && found.status === 404 && isKept ? { ok: true } : found;
};

/**
 * 일정을 고치는 요청(scope·calendarId)이 일정을 어디에 두는지. 둘 다 없으면 지금 자리 그대로다.
 * calendarId가 null이나 ""이면 기본 캘린더로 옮긴다. 일정을 고칠 권한은 부르는 쪽이 먼저 본다.
 * @param {object} user req.user
 * @param {object} event 지금 일정
 * @param {{ scope?: unknown, calendarId?: unknown }} body
 * @returns {Promise<{ ok: true, placement: { scope: string, calendarId?: unknown, user: unknown } } | { ok: false, status: number, message: string }>}
 */
export const resolvePlacement = async (user, event, body) => {
  if (body.scope !== undefined && !SCOPES.includes(body.scope)) return deny(400, FIELD_INVALID("scope"));
  const picksCalendar = "calendarId" in body;
  let scope = body.scope ?? event.scope;
  let calendarId = scope === event.scope ? event.calendarId : undefined;

  if (picksCalendar) {
    const picked = await requestedCalendar(user, event, body.calendarId);
    if (!picked.ok) return picked;
    calendarId = body.calendarId || undefined;
    if (calendarId) scope = picked.calendar?.scope ?? event.scope;
    if (scope === "school" && picked.calendar && String(picked.calendar.school) !== String(event.school)) {
      return deny(400, FIELD_INVALID("calendarId"));
    }
  }

  if (scope === event.scope) return { ok: true, placement: { scope, calendarId, user: event.user } };
  // 수업·메모·활동 마감에서 온 일정은 주인마다 따로 만들어지므로 학교 일정이 될 수 없다
  if (isSyncedEvent(event)) return deny(400, FIELD_INVALID("scope"));
  if (scope === "school" && !canManageSchoolCalendar(user, event.school)) return deny(403, PERMISSION_DENIED);
  // 학교 일정을 개인 일정으로 옮기면 옮긴 사람의 것이 된다(만든 사람의 캘린더로 사라지지 않게)
  return { ok: true, placement: { scope, calendarId, user: scope === "personal" ? user._id : event.user } };
};

/**
 * 새 일정을 어디에 두는지. 고칠 때와 같은 규칙이라, 캘린더를 골랐으면 scope는 그 캘린더를 따른다.
 * @param {object} user req.user
 * @param {{ scope: unknown, school: unknown, calendarId?: unknown }} body
 */
export const placeNewEvent = async (user, { scope, school, calendarId }) => {
  if (!SCOPES.includes(scope)) return deny(400, FIELD_INVALID("scope"));
  const placed = await resolvePlacement(user, { scope, school, user: user._id }, { calendarId });
  if (placed.ok && placed.placement.scope === "school" && !canManageSchoolCalendar(user, school)) return deny(403, PERMISSION_DENIED);
  return placed;
};

/**
 * 사용자 캘린더를 지우기 전에 그 안의 일정을 정리한다.
 *  - 공개 캘린더: 일정을 기본 캘린더로 돌려 전처럼 보이게 한다.
 *  - 「본인만 보기」 캘린더: 일정에 캘린더 표시를 남긴다. 캘린더가 없는 표시는 남에게 보이지 않는다
 *    (services/calendarReadAccess.js). 떼면 기본 캘린더의 일정이 되어 모두에게 보인다.
 */
export const releaseCalendarEvents = async (academyId, calendar) => {
  if (calendar.isPrivate) return;
  await CalendarEvent(academyId).updateMany({ calendarId: calendar._id }, { $unset: { calendarId: "" } });
};
