import { Dispatch, SetStateAction } from "react";
import { TChatMessage } from "types/chat";
import useChatThreadAPI from "hooks/useChatThreadAPI";
import { useBoardChatEdit } from "pages/boards/altBoard/useBoardChatEdit";

/**
 * DM·그룹 채팅에서 내 글 메시지를 입력칸으로 고치기.
 * 보드 채팅과 같은 고치기 흐름(Esc 취소, Enter 저장, 쓰던 글 되돌리기)에 DM 메시지 API만 바꿔 끼운다.
 */
export function useDirectChatEdit(
  roomId: string | undefined,
  input: string,
  setInput: (value: string) => void,
  setMessages: Dispatch<SetStateAction<TChatMessage[]>>,
  focusInput: () => void
) {
  const { UChatMessage } = useChatThreadAPI();
  return useBoardChatEdit({
    roomId: roomId || "",
    input,
    setInput,
    setMessages,
    focusInput,
    save: (messageId, content) =>
      UChatMessage({ params: { roomId: roomId || "", messageId }, data: { content } }),
  });
}
