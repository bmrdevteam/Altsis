/**
 * 보드 채팅 읽음 완료 후 Navbar Chat.loadRooms만 다시 돌리기 위한 최소 이벤트.
 * new_message / 열린 방 억제 / 낙관적 뱃지 로직은 넣지 않는다.
 */

const EVENT = "altsis:chat-rooms-reload";

export function requestChatRoomsReload() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function subscribeChatRoomsReload(handler: () => void) {
  if (typeof window === "undefined") {
    return () => {};
  }
  const onEvent = () => handler();
  window.addEventListener(EVENT, onEvent);
  return () => window.removeEventListener(EVENT, onEvent);
}

/**
 * 메시지를 지운 뒤 목록 미리보기를 서버 값으로 다시 부른다(#2704). 서버는 지운 글이 마지막 글이면 미리보기를
 * 「삭제된 메시지」로 바꾸지만, 지운 사람에게는 소켓을 보내지 않아 목록이 새로고침 전까지 옛 값이었다.
 * 지우기를 부르는 화면이 넷(메신저·보드 채팅·스레드·DM)이라 API 쪽에서 한 번 감싼다.
 */
export const afterChatDelete =
  <A extends unknown[], R>(write: (...args: A) => Promise<R>) =>
  async (...args: A): Promise<R> => {
    const result = await write(...args);
    requestChatRoomsReload();
    return result;
  };
