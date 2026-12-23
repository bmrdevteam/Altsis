import i18n from "i18n";

/**
 * 수업에서 온 일정의 설명. 서버가 「강의실: ○○」로 저장한다(backend controllers/calendarEvents.js).
 * 저장 값은 그대로 두고 그릴 때만 본다: 한국어 화면은 저장된 글 그대로,
 * 다른 언어는 정확히 그 꼴(앞말 + 일정의 강의실)일 때만 사전의 글로. 사용자가 쓴 설명은 그대로다.
 */
const ROOM_PREFIX = "\uAC15\uC758\uC2E4: ";

export function shownEventDescription(event: { description?: string; location?: string }): string | undefined {
  const { description, location } = event;
  if (!description || !location || (i18n.language || "ko").startsWith("ko")) return description;
  return description === `${ROOM_PREFIX}${location}` ? i18n.t("common:cal.pop.roomLine", { room: location }) : description;
}
