import i18n from "i18n";
import { TChatRoom } from "types/chat";

/** 목록에 적는 채팅방 이름: 보드 방은 보드 이름, 이름이 없는 대화는 나를 뺀 사람들. */
export const chatRoomName = (room: TChatRoom, currentUserId: string): string => {
  if (room.type === "board") {
    if (room.isGeneral) return room.boardName || room.name || i18n.t("common:msgr.general");
    const boardLabel = room.boardName || i18n.t("common:msgr.board");
    return `${boardLabel} · ${room.name || i18n.t("common:msgr.teamRoom")}`;
  }
  if (room.name) return room.name;
  const others = room.participants.filter((p) => p.userId !== currentUserId);
  if (others.length === 0) return i18n.t("common:msgr.chat");
  return others.map((p) => p.userName || p.userId).join(", ");
};
