/**
 * 수업에서 온 일정의 설명. 서버가 「강의실: ○○」로 저장한다(backend services/enrollmentCalendarSync.js).
 * 강의실은 화면이 제 칸에 이미 보이므로, 그 글뿐인 설명은 그리지 않는다. 사용자가 쓴 설명은 그대로다.
 */
const ROOM_PREFIX = "\uAC15\uC758\uC2E4: ";

export function shownEventDescription(event: { description?: string; location?: string }): string | undefined {
  const { description, location } = event;
  if (!description) return undefined;
  return location && (description === location || description === `${ROOM_PREFIX}${location}`) ? undefined : description;
}
