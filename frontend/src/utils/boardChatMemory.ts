/**
 * 보드 채팅을 떠났다 돌아와도 고른 방과 쓰던 글을 잇는다(#2584).
 * 탭을 옮기면 채팅 화면이 내려가 둘 다 잃었고, 팀방에서 쓰다 돌아오면 「전체 채팅」이 열려 팀방 말이 보드 전체에 갈 뻔했다.
 * 이 창(sessionStorage)에서만 기억한다.
 */
const ROOM_KEY = (boardId: string) => `boardChat:room:${boardId}`;
const DRAFT_KEY = (roomId: string) => `boardChat:draft:${roomId}`;

const read = (key: string) => {
  try { return sessionStorage.getItem(key) || ""; } catch { return ""; }
};
const write = (key: string, value: string) => {
  try { if (value) sessionStorage.setItem(key, value); else sessionStorage.removeItem(key); } catch { /* 저장소를 못 쓰면 기억하지 않는다 */ }
};

export const lastBoardChatRoom = (boardId: string) => (boardId ? read(ROOM_KEY(boardId)) : "");
export const rememberBoardChatRoom = (boardId: string, roomId: string | null) => boardId && write(ROOM_KEY(boardId), roomId || "");
export const boardChatDraft = (roomId: string) => (roomId ? read(DRAFT_KEY(roomId)) : "");
export const rememberBoardChatDraft = (roomId: string, text: string) => roomId && write(DRAFT_KEY(roomId), text);
