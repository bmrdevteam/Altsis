/**
 * @file 보드 채팅 스레드 답글과 DM 메시지 고치기 API.
 * useAPIv2가 너무 커서(큰 파일 래칫) 채팅 3차 API는 여기 따로 둔다.
 */
import useDatabase from "hooks/useDatabase";
import { TChatMessage } from "types/chat";
import { afterChatWrite } from "utils/chatRoomsReload";

export type TThreadReplyResult = {
  message: TChatMessage;
  threadReplyCount: number;
  threadLastReplyAt: string;
  threadRepliers?: string[];
};

export default function useChatThreadAPI() {
  const database = useDatabase();

  const threadPath = (p: { boardId: string; roomId: string; messageId: string }) =>
    `boards/${p.boardId}/chat/rooms/${p.roomId}/messages/${p.messageId}/thread`;

  /** 원글과 스레드 답글(오래된 순) */
  async function RBoardChatThread(props: {
    params: { boardId: string; roomId: string; messageId: string };
  }) {
    const { parent, replies } = await database.R({ location: threadPath(props.params) });
    return { parent: parent as TChatMessage, replies: (replies || []) as TChatMessage[] };
  }

  /** 스레드에 글 답글 달기 */
  async function CBoardChatThreadReply(props: {
    params: { boardId: string; roomId: string; messageId: string };
    data: { content: string };
  }) {
    const result = await database.C({ location: threadPath(props.params), data: props.data });
    return result as TThreadReplyResult;
  }

  /** DM·그룹 채팅 내 글 메시지 고치기 */
  async function UChatMessage(props: {
    params: { roomId: string; messageId: string };
    data: { content: string };
  }) {
    const { message } = await database.U({
      location: `chats/rooms/${props.params.roomId}/messages/${props.params.messageId}`,
      data: props.data,
    });
    return { message: message as TChatMessage };
  }

  return { RBoardChatThread, CBoardChatThreadReply, UChatMessage: afterChatWrite(UChatMessage) };
}
