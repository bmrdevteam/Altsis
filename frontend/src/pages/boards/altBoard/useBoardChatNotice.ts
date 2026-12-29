import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import { Socket } from "socket.io-client";
import useAPIv2 from "hooks/useAPIv2";
import { TChatMessage, TChatRoom, TChatRoomNotice } from "types/chat";

type Options = {
  boardId: string;
  roomId: string;
  room?: TChatRoom | null;
  socket: Socket | null;
  /** 방 목록의 room도 맞춘다 (다시 열 때 옛 공지가 보이지 않게) */
  onRoomUpdated?: (room: TChatRoom) => void;
};

/** 방 위 공지: 처음엔 room.notice, 이후 내 고정·내림과 다른 사람의 room_notice 소켓으로 바뀐다 */
export function useBoardChatNotice({
  boardId,
  roomId,
  room,
  socket,
  onRoomUpdated,
}: Options) {
  const { BoardChatAPI } = useAPIv2();
  const [notice, setNoticeState] = useState<TChatRoomNotice | null>(
    room?.notice ?? null
  );
  const roomRef = useRef(room);
  roomRef.current = room;
  const onRoomUpdatedRef = useRef(onRoomUpdated);
  onRoomUpdatedRef.current = onRoomUpdated;

  useEffect(() => {
    setNoticeState(roomRef.current?.notice ?? null);
  }, [roomId]);

  const setNotice = (next: TChatRoomNotice | null) => {
    setNoticeState(next);
    const current = roomRef.current;
    if (current && current._id === roomId) {
      onRoomUpdatedRef.current?.({ ...current, notice: next });
    }
  };
  const setNoticeRef = useRef(setNotice);
  setNoticeRef.current = setNotice;

  useEffect(() => {
    if (!socket || !roomId) return undefined;
    const handleNotice = (data: { room: string; notice: TChatRoomNotice | null }) => {
      if (String(data.room) !== String(roomId)) return;
      setNoticeRef.current(data.notice ?? null);
    };
    socket.on("room_notice", handleNotice);
    return () => {
      socket.off("room_notice", handleNotice);
    };
  }, [socket, roomId]);

  const pin = async (message: TChatMessage) => {
    if (notice && notice.message !== message._id) {
      if (!window.confirm(i18n.t("boards:chat.notice.replaceConfirm"))) return;
    }
    try {
      const { notice: pinned } = await BoardChatAPI.UBoardChatRoomNotice({
        params: { boardId, roomId },
        data: { messageId: message._id },
      });
      setNotice(pinned);
    } catch {
      window.alert(i18n.t("boards:chat.notice.pinFailed"));
    }
  };

  const unpin = async () => {
    if (!window.confirm(i18n.t("boards:chat.notice.unpinConfirm"))) return;
    try {
      await BoardChatAPI.DBoardChatRoomNotice({ params: { boardId, roomId } });
      setNotice(null);
    } catch {
      window.alert(i18n.t("boards:chat.notice.unpinFailed"));
    }
  };

  return { notice, setNotice, pin, unpin };
}
