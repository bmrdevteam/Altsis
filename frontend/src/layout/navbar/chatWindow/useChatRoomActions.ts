import i18n from "i18n";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TChatRoom } from "types/chat";

type Options = {
  onUpdated?: (room: TChatRoom) => void;
  /** 보관하거나 나가서 이 방을 더 보지 않을 때 */
  onGone: () => void;
};

/** 대화 목록의 줄 메뉴와 열린 대화의 메뉴가 함께 쓰는 일: 고정, 보관, 나가기(여럿이 있는 방만) */
export function useChatRoomActions({ onUpdated, onGone }: Options) {
  const { ChatAPI } = useAPIv2();

  const pin = async (room: TChatRoom) => {
    try {
      const { isPinned } = await ChatAPI.UChatRoomPin({ params: { roomId: room._id } });
      onUpdated?.({ ...room, isPinned });
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const archive = async (room: TChatRoom) => {
    try {
      await ChatAPI.UChatRoomArchive({ params: { roomId: room._id } });
      onGone();
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const leave = async (room: TChatRoom) => {
    if (!window.confirm(i18n.t("common:msgr.leaveConfirm"))) return;
    try {
      await ChatAPI.DChatRoom({ params: { roomId: room._id } });
      onGone();
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return { pin, archive, leave };
}
