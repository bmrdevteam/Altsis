/**
 * 상단바 메시지 창을 다른 화면(보드 채팅 탭 등)에서 열 때 쓰는 이벤트.
 * Chat.tsx가 받아 창을 열고 보드 채팅방이나 1:1 상대를 고른다.
 */

const EVENT = "altsis:open-chat-panel";

export type TDirectPartner = {
  /** user ObjectId */
  user: string;
  userId: string;
  userName: string;
  profile?: string;
};

export type TOpenChatPanel = {
  /** 이 사람과의 1:1을 연다(1:1은 메시지 창 한 곳에서만 본다) */
  directUser?: TDirectPartner;
  /** 열 보드 채팅방 id */
  boardRoomId?: string;
  /** 보드 id (방 목록에 아직 없을 때 대신 씀) */
  boardId?: string;
  /** 화면 전체로 연다 */
  fullscreen?: boolean;
};

export function openChatPanel(detail: TOpenChatPanel) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<TOpenChatPanel>(EVENT, { detail }));
}

export function subscribeOpenChatPanel(handler: (detail: TOpenChatPanel) => void) {
  if (typeof window === "undefined") return () => {};
  const onEvent = (e: Event) => handler((e as CustomEvent<TOpenChatPanel>).detail || {});
  window.addEventListener(EVENT, onEvent);
  return () => window.removeEventListener(EVENT, onEvent);
}
