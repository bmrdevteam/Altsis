/**
 * 보드 채팅 아이콘 (메시지 목록에 보이는 보드 아이콘).
 * 고를 수 있는 이름은 프런트 utils/boardChatIcon.ts와 같다.
 * 비우면 프런트가 표지 이미지, 그것도 없으면 보드 색 위 이름 첫 글자로 그린다.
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
];

/** 목록에 있는 이름만 남기고, 나머지(빈 값 포함)는 자동(undefined)으로 */
export const normalizeBoardChatIcon = (value) =>
  typeof value === "string" && BOARD_CHAT_ICONS.includes(value) ? value : undefined;

/** 내 채팅 목록의 보드 방에 붙일 아이콘 재료 */
export const boardChatLook = (board) => ({
  boardCoverColor: board?.coverColor || undefined,
  boardCoverImage: board?.coverImage || undefined,
  boardChatIcon: normalizeBoardChatIcon(board?.chatIcon),
});
