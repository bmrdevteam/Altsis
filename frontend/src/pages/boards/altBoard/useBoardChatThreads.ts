import { Dispatch, SetStateAction, useEffect, useState } from "react";
import { Socket } from "socket.io-client";
import { TChatMessage } from "types/chat";

export type TThreadReplyEvent = {
  room: string;
  parentId: string;
  message: TChatMessage;
  threadReplyCount: number;
  threadLastReplyAt: string;
  /** 답글 단 사람 id (최근 순, 몇 명만) */
  threadRepliers?: string[];
};

/** 원글의 답글 수·마지막 답글 시각을 바꾼다 */
export const applyThreadCount = (
  messages: TChatMessage[],
  parentId: string,
  threadReplyCount: number,
  threadLastReplyAt: string,
  threadRepliers?: string[]
) =>
  messages.map((m) =>
    m._id === parentId
      ? {
          ...m,
          threadReplyCount,
          threadLastReplyAt,
          ...(threadRepliers ? { threadRepliers } : {}),
        }
      : m
  );

/**
 * 보드 채팅방의 스레드: 지금 연 스레드(원글 id)와 원글 아래 답글 수 맞추기.
 * 답글 자체는 스레드 패널이 불러오고 thread_reply로 이어 받는다.
 */
export function useBoardChatThreads({
  roomId,
  socket,
  setMessages,
}: {
  roomId: string;
  socket: Socket | null;
  setMessages: Dispatch<SetStateAction<TChatMessage[]>>;
}) {
  const [openId, setOpenId] = useState<string | null>(null);

  // 방을 옮기면 스레드를 닫는다
  useEffect(() => setOpenId(null), [roomId]);

  useEffect(() => {
    if (!socket || !roomId) return undefined;
    const handleReply = (data: TThreadReplyEvent) => {
      if (String(data.room) !== String(roomId)) return;
      setMessages((prev) =>
        applyThreadCount(
          prev,
          String(data.parentId),
          data.threadReplyCount,
          data.threadLastReplyAt,
          data.threadRepliers
        )
      );
    };
    // 답글을 지우면 서버가 다시 센 수(#2665)
    const handleCount = (data: { room: string; parentId: string; threadReplyCount: number }) => {
      if (String(data.room) !== String(roomId)) return;
      setMessages((prev) => prev.map((m) => (m._id === String(data.parentId) ? { ...m, threadReplyCount: data.threadReplyCount } : m)));
    };
    socket.on("thread_reply", handleReply);
    socket.on("thread_count", handleCount);
    return () => {
      socket.off("thread_reply", handleReply);
      socket.off("thread_count", handleCount);
    };
  }, [socket, roomId, setMessages]);

  /** 내가 단 답글: 원글 아래 수를 바로 올린다 */
  const onReplied = (parentId: string, count: number, lastAt: string, repliers?: string[]) =>
    setMessages((prev) => applyThreadCount(prev, parentId, count, lastAt, repliers));

  return { openId, open: setOpenId, close: () => setOpenId(null), onReplied };
}
