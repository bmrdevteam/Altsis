/**
 * 보드 채팅 아이콘으로 고를 수 있는 앱 아이콘 (백엔드 services/boardChatIcon.js와 같은 목록).
 * 고르지 않으면 표지 이미지, 그것도 없으면 보드 색 위에 이름 첫 글자를 쓴다.
 */
export const BOARD_CHAT_ICONS = [
  "forum",
  "chatBubble",
  "school",
  "users",
  "editNote",
  "pin",
  "eventCalendar",
  "menuBook",
  "article",
  "dashboard",
  "meetingRoom",
  "sparkle",
] as const;

export type TBoardChatIcon = (typeof BOARD_CHAT_ICONS)[number];

export const isBoardChatIcon = (value: unknown): value is TBoardChatIcon =>
  typeof value === "string" && (BOARD_CHAT_ICONS as readonly string[]).includes(value);

/** 보드 이름 첫 글자 (빈 이름이면 "#") */
export const boardInitial = (name?: string | null) => {
  const first = Array.from((name || "").trim())[0];
  return first ? first.toUpperCase() : "#";
};
