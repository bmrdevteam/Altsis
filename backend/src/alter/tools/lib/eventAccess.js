/**
 * 일정 쓰기 도구가 고칠 일정과 넣을 캘린더를 고르는 곳. 권한 판정은 policy/calendarAccess.js가 하고,
 * 저장은 화면 컨트롤러(controllers/calendarEvents.js)를 같은 사용자로 부른다(tools/lib/controllerCall.js).
 */

import mongoose from "mongoose";
import { CalendarEvent, UserCalendar } from "../../../models/index.js";
import { canWriteSchoolCalendar, writableEventScope } from "../../policy/calendarAccess.js";

/**
 * 고치기·지우기 도구가 실제로 다루는 범위(eval/pillars/scheduleCapabilities.js가 센다).
 * repeat: 반복 일정(반복 전체), occurrence: 반복 일정의 한 회차만(#762), school: 학교 일정(학교 관리자).
 */
export const EVENT_WRITE_REACH = {
  update_my_calendar_event: ["repeat", "occurrence", "school"],
  delete_my_calendar_event: ["repeat", "occurrence", "school"],
};

export const schoolIdOf = (ctx) => String(ctx?.schoolId || ctx?.school?._id || "");

/** 화면 컨트롤러는 req.user.academyId로 학원 DB를 고른다. 시험 ctx의 사용자에는 없을 수 있어 채운다. */
export const controllerUser = (ctx) => {
  const user = ctx?.user;
  if (!user || user.academyId) return user;
  const plain = typeof user.toObject === "function" ? user.toObject() : user;
  return { ...plain, academyId: ctx.academyId };
};

/** Alter가 고치거나 지울 수 있는 일정과 그 범위. 아니면 null. */
export const findWritableEvent = async (ctx, eventId) => {
  if (!mongoose.isValidObjectId(eventId)) return null;
  const load = ctx?.loadCalendarEvent || ((id) => CalendarEvent(ctx.academyId).findById(id));
  const event = await load(eventId);
  const scope = writableEventScope(event, ctx?.user, schoolIdOf(ctx));
  return scope ? { event, scope } : null;
};

/** 수업 시간표·메모에서 온 일정. 캘린더 화면에서도 읽기 전용이다(#762). */
export const SYNCED_EVENT =
  "수업 시간표(또는 시간표 메모)에서 온 일정이라 Alter도 캘린더 화면도 고치거나 지울 수 없습니다(화면에서도 읽기 전용). '캘린더에서 고치라'고 안내하지 마세요. 보강·변경을 알리려면 그날 개인 일정을 따로 넣을지 물으세요. 그때 원래 수업 회차는 시간표에 그대로 남는다고 말하세요.";

/** 고칠 수 없는 일정이면 그 까닭(수업·메모 일정만 따로 말한다). 아니면 "". */
export const notWritableReason = async (ctx, eventId) => {
  if (!mongoose.isValidObjectId(eventId)) return "";
  const load = ctx?.loadCalendarEvent || ((id) => CalendarEvent(ctx.academyId).findById(id));
  try {
    const event = await load(eventId);
    return event && event.sourceType && event.sourceType !== "manual" ? SYNCED_EVENT : "";
  } catch {
    return "";
  }
};

const norm = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();

/**
 * 일정을 넣을 수 있는 캘린더(분류) 목록: 본인 개인 캘린더, 학교 일정이면 이 학교의 학교 캘린더.
 * @returns {Promise<Array<{ _id: string, name: string }>>}
 */
export const loadAssignableCalendars = async (ctx, { school = false } = {}) => {
  const schoolId = schoolIdOf(ctx);
  if (school && !canWriteSchoolCalendar(ctx?.user, schoolId)) return [];
  const load =
    ctx?.listUserCalendars ||
    ((query) => UserCalendar(ctx.academyId).find(query).sort({ isDefault: -1, createdAt: 1 }).select("name").lean());
  const query = school ? { scope: "school", school: schoolId } : { scope: "personal", user: ctx?.user?._id };
  const rows = (await load(query)) || [];
  return rows.map((row) => ({ _id: String(row._id), name: String(row.name || "") })).filter((row) => row.name);
};

/**
 * 이름으로 캘린더를 고른다. 같은 이름이 먼저, 없으면 이름을 품은 것 하나. 못 고르면 { error, summary }.
 */
/**
 * 캘린더 이름이 아니라 일정 종류를 뜻하는 말("개인 일정", "내 캘린더", "기본"). 같은 이름의 캘린더가 없으면 기본 캘린더로 넣는다(#723).
 */
const GENERIC_CALENDAR = /^(?:내|나의|제|저의|본인|개인|기본|개인용)?(?:일정|캘린더|달력|분류)?$/;
export const isGenericCalendarName = (name) => {
  const want = norm(name).replace(/(?:캘린더|달력|일정)$/, "");
  return GENERIC_CALENDAR.test(want);
};

export const pickCalendar = (calendars, name) => {
  const want = norm(name);
  const exact = calendars.filter((row) => norm(row.name) === want);
  if (!exact.length && isGenericCalendarName(name)) return null;
  const loose = exact.length ? exact : calendars.filter((row) => norm(row.name).includes(want) || want.includes(norm(row.name)));
  if (loose.length === 1) return loose[0];
  const names = calendars.map((row) => `「${row.name}」`).join(", ");
  if (!calendars.length) return { error: "NOT_FOUND", summary: "넣을 수 있는 캘린더(분류)가 없습니다. calendar 없이 넣거나, 캘린더 화면에서 먼저 만들어 달라고 안내하세요." };
  return {
    error: loose.length > 1 ? "AMBIGUOUS" : "NOT_FOUND",
    summary: `「${name}」 캘린더를 ${loose.length > 1 ? "하나로 고르지 못했습니다" : "찾지 못했습니다"}. 넣을 수 있는 캘린더: ${names}. 어느 것인지 사용자에게 물으세요.`,
  };
};
