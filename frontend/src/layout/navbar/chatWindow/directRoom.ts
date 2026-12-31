import { TChatRoom } from "types/chat";
import { TDirectPartner } from "utils/chatPanelEvents";
import { directPartnerOf } from "utils/directChats";

/** 이 사람과의 1:1 방. 없으면 undefined */
export const findDirectRoom = (rooms: TChatRoom[], partnerId: string, myId?: string) =>
  rooms.find((room) => directPartnerOf(room, myId)?.user === partnerId);

/**
 * 아직 나눈 말이 없는 사람과의 빈 대화. 이름을 눌러 보기만 해도 상대 목록에 빈 방이 생기지 않게,
 * 방은 첫 메시지를 보낼 때 만든다. `_id`가 비어 있으면 아직 없는 방이다.
 */
export const directRoomStub = (me: TDirectPartner, partner: TDirectPartner): TChatRoom => {
  const now = new Date().toISOString();
  return {
    _id: "",
    type: "direct",
    participants: [me, partner].map((person) => ({ ...person, joinedAt: now })),
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
};

/** 쓰던 글을 적어 둘 이름표. 1:1은 방이 생기기 전과 뒤가 같도록 상대로 정한다. */
export const roomDraftKey = (room: TChatRoom | null, myId?: string) => {
  const partner = directPartnerOf(room, myId);
  return partner ? `direct:${partner.user}` : room?._id || "";
};
