/**
 * 캘린더와 일정을 누가 어디까지 읽는지 한곳에서 정한다.
 *
 * 일정 목록(GET /calendar-events)과 캘린더 목록(GET /user-calendars)이 같은 판정을 쓴다.
 * 개인 일정의 조건은 personalEvents 하나가 만들고, 소유자 조건이 늘 들어간다. 조회 꼴(scope)마다
 * 조건을 따로 붙이지 않는다.
 *
 * 범위:
 *  - 학교 일정: 로그인한 사람 모두.
 *  - 내 개인 일정: 늘 전부.
 *  - 다른 사람의 개인 일정: 한 번에 한 사람 것만. 「본인만 보기」 캘린더(지운 것도)의 일정과 시간표 메모에서 온 일정은 뺀다
 *    (메모를 본인만 읽는 것은 registrationAccess·listEnrollmentsFor와 같다).
 *  - 학부모 전용 계정: 자기 것과 자녀 것만(#2363).
 */
import { Registration, UserCalendar } from "../models/index.js";
import { FIELD_INVALID, PERMISSION_DENIED } from "../messages/index.js";
import { personalCalendarListFilter, personalEventVisibilityFilter } from "../utils/calendarAuth.js";
import { isObjectIdString } from "./enrollmentAccess.js";
import { isParentAccount } from "./parentAccess.js";

const EVENT_SCOPES = ["school", "personal"];

const deny = (status, message) => ({ ok: false, status, message });

/**
 * 누구의 캘린더를 읽는 요청인지. 주지 않으면 본인이다.
 * @param {object} viewer req.user
 * @param {unknown} requested 요청이 보낸 사용자 _id
 * @returns {Promise<{ ok: true, ownerId: string } | { ok: false, status: number, message: string }>}
 */
export const resolveCalendarOwner = async (viewer, requested) => {
  const me = String(viewer._id);
  if (requested === undefined || requested === "") return { ok: true, ownerId: me };
  if (!isObjectIdString(requested)) return deny(400, FIELD_INVALID("user"));
  if (requested === me) return { ok: true, ownerId: me };
  if (isParentAccount(viewer)) {
    const isChild = await Registration(viewer.academyId).exists({ user: requested, "parents.user": viewer._id });
    if (!isChild) return deny(403, PERMISSION_DENIED);
  }
  return { ok: true, ownerId: requested };
};

/** 한 사람(ownerId)의 개인 일정 가운데 viewer가 읽을 수 있는 것. */
const personalEvents = async (viewer, ownerId) => {
  const own = { scope: "personal", user: ownerId };
  if (ownerId === String(viewer._id)) return own;
  const people = { viewerId: String(viewer._id), targetUserId: ownerId };
  const openCalendars = await UserCalendar(viewer.academyId)
    .find(personalCalendarListFilter(people))
    .select("_id")
    .lean();
  return {
    ...own,
    sourceType: { $ne: "memo" },
    ...personalEventVisibilityFilter({
      ...people,
      openCalendarIds: openCalendars.map((calendar) => calendar._id),
    }),
  };
};

/**
 * 일정 조회에 늘 붙이는 조건.
 * @param {object} viewer req.user
 * @param {{ user?: unknown, scope?: unknown }} request scope를 주지 않으면 학교 일정과 개인 일정을 함께 읽는다
 * @returns {Promise<{ ok: true, filter: object } | { ok: false, status: number, message: string }>}
 */
export const readableEventsFilter = async (viewer, { user, scope } = {}) => {
  if (scope && !EVENT_SCOPES.includes(scope)) return deny(400, FIELD_INVALID("scope"));
  const owner = await resolveCalendarOwner(viewer, user);
  if (!owner.ok) return owner;

  const school = { scope: "school" };
  if (scope === "school") return { ok: true, filter: school };
  const personal = await personalEvents(viewer, owner.ownerId);
  return { ok: true, filter: scope === "personal" ? personal : { $or: [school, personal] } };
};

/**
 * 내게 알릴 일정: 내가 만든 일정과, 내가 속한 학교의 학교 일정. 학교 전체 알림을 받는 사람(services/scheduler.js)과 같은 소속 판정이다.
 * @param {object} viewer req.user
 */
export const myEventsFilter = (viewer) => ({
  $or: [
    { user: viewer._id },
    { scope: "school", school: { $in: (viewer.schools || []).map((one) => one.school).filter(Boolean) } },
  ],
});
