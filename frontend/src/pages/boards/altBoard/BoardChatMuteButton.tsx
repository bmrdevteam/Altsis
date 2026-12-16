import { useEffect, useState } from "react";
import useAPIv2 from "hooks/useAPIv2";
import { TChatRoom } from "types/chat";
import { BellIcon } from "layout/navbar/chatUi/PanelIcons";
import { requestChatRoomsReload } from "utils/chatRoomsReload";
import style from "./boardChat.module.scss";

type Props = {
  boardId: string;
  room: TChatRoom;
  onRoomUpdated?: (room: TChatRoom) => void;
};

/** 머리글: 이 방 알림 끄기·켜기 (나만). 끈 방은 나를 멘션할 때만 알림이 온다. */
const BoardChatMuteButton = ({ boardId, room, onRoomUpdated }: Props) => {
  const { BoardChatAPI } = useAPIv2();
  const [muted, setMuted] = useState(!!room.isMuted);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setMuted(!!room.isMuted);
  }, [room._id, room.isMuted]);

  const toggle = async () => {
    if (isSaving) return;
    const next = !muted;
    setIsSaving(true);
    setMuted(next);
    try {
      const { isMuted } = await BoardChatAPI.UBoardChatRoomMute({
        params: { boardId, roomId: room._id },
        data: { muted: next },
      });
      setMuted(isMuted);
      onRoomUpdated?.({ ...room, isMuted });
      requestChatRoomsReload();
    } catch {
      setMuted(!next);
    } finally {
      setIsSaving(false);
    }
  };

  const label = muted
    ? "이 방 알림 켜기 (지금은 나를 멘션할 때만 알려요)"
    : "이 방 알림 끄기 (나를 멘션하면 그대로 알려요)";
  return (
    <button
      type="button"
      className={style.nav_btn}
      onClick={toggle}
      disabled={isSaving}
      aria-pressed={muted}
      aria-label={label}
      title={label}
    >
      <BellIcon off={muted} />
    </button>
  );
};

export default BoardChatMuteButton;
