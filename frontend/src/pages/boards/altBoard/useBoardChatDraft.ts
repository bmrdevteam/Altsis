import { useEffect, useRef } from "react";
import { boardChatDraft, rememberBoardChatDraft, rememberBoardChatRoom } from "utils/boardChatMemory";

export { lastBoardChatRoom } from "utils/boardChatMemory";

/**
 * 방마다 쓰던 글을 기억한다(#2584: 탭을 옮겼다 오면 쓰던 글이 사라졌다).
 * 방을 열 때 restore()로 그 방의 글을 받고, 그 뒤 입력칸 글을 그 방에 적어 둔다.
 * 메시지를 고치는 동안의 입력칸 글은 쓰던 글이 아니라 적지 않는다.
 */
export function useBoardChatDraft(roomId: string, input: string, editing: boolean) {
  const openedRef = useRef("");
  useEffect(() => {
    if (openedRef.current === roomId && !editing) rememberBoardChatDraft(roomId, input);
  }, [input, roomId]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    restore: () => {
      openedRef.current = roomId;
      return boardChatDraft(roomId);
    },
  };
}

/** 보드마다 마지막으로 본 방을 기억한다(#2584: 돌아오면 「전체 채팅」이 열려 팀방 말이 보드 전체에 갈 뻔했다). */
export function useRememberedBoardChatRoom(boardId: string, roomId: string | null) {
  useEffect(() => {
    if (roomId) rememberBoardChatRoom(boardId, roomId);
  }, [boardId, roomId]);
}
