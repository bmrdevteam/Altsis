/**
 * 지금 화면에 열려 있는 채팅방(1:1 창, 보드 채팅 탭). 열린 방에 온 메시지는 그 화면이 읽음 처리한 뒤
 * 목록을 다시 부르므로(requestChatRoomsReload), 상단바가 읽음 전에 미리 불러 뱃지를 다시 올리지 않게 한다.
 */

const openRooms = new Map<string, number>();

/** 방을 열었다고 알린다. 돌려준 함수를 부르면 닫힌 것으로 본다. */
export function markChatRoomOpen(roomId: string): () => void {
  openRooms.set(roomId, (openRooms.get(roomId) || 0) + 1);
  return () => {
    const left = (openRooms.get(roomId) || 1) - 1;
    if (left <= 0) openRooms.delete(roomId);
    else openRooms.set(roomId, left);
  };
}

/** 열려 있고 화면이 보이는 중이면 true */
export function isChatRoomOpen(roomId?: string | null): boolean {
  if (!roomId) return false;
  if (typeof document !== "undefined" && document.visibilityState !== "visible") {
    return false;
  }
  return openRooms.has(String(roomId));
}
