import { isSchoolManager } from "./schoolManager.js";

/**
 * 학교 캘린더(기본·사용자 정의) 추가/수정/삭제 가능 여부
 * @param {{ auth?: string, schools?: unknown[] } | null | undefined} user
 * @param {unknown} [schoolId]
 * @returns {boolean}
 */
export const canManageSchoolCalendar = (user, schoolId) =>
  isSchoolManager(user, schoolId);

/**
 * 일정에 calendarId를 붙일 수 있는지.
 * 학교 캘린더: 해당 학교 관리자만. 개인 캘린더: 소유자만.
 *
 * @param {{ auth?: string, _id?: unknown } | null | undefined} user
 * @param {{ scope?: string, user?: unknown, school?: unknown } | null | undefined} calendar
 * @returns {boolean}
 */
export const canAssignEventToCalendar = (user, calendar) => {
  if (!user || !calendar) return false;
  if (calendar.scope === "school") {
    return canManageSchoolCalendar(user, calendar.school);
  }
  return String(calendar.user) === String(user._id);
};

/**
 * 타인 일정 조회 시 보여도 되는 일정만 고르는 조건: 기본 캘린더의 일정과, 공개된 사용자 캘린더의 일정.
 * 비공개 캘린더를 빼는 꼴로 쓰면 지워진 비공개 캘린더의 일정이 남에게 보인다.
 * 본인 조회이면 null.
 *
 * @param {{ viewerId: string, targetUserId: string, openCalendarIds?: unknown[] }} args
 * @returns {object | null}
 */
export const personalEventVisibilityFilter = ({
  viewerId,
  targetUserId,
  openCalendarIds = [],
}) => {
  if (!viewerId || !targetUserId) return null;
  if (String(viewerId) === String(targetUserId)) return null;
  // null은 칸이 없는 일정에도 맞는다
  return { $or: [{ calendarId: null }, { calendarId: { $in: openCalendarIds } }] };
};

/**
 * 사용자 캘린더 목록에서 개인 캘린더 조회 조건.
 * 타인 조회 시 isPrivate 캘린더는 제외한다.
 *
 * @param {{ viewerId: string, targetUserId: string }} args
 * @returns {{ user: string, scope: "personal", isPrivate?: { $ne: true } }}
 */
export const personalCalendarListFilter = ({ viewerId, targetUserId }) => {
  const filter = {
    user: targetUserId,
    scope: "personal",
  };
  if (String(viewerId) !== String(targetUserId)) {
    filter.isPrivate = { $ne: true };
  }
  return filter;
};
