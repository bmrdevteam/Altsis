import crypto from "crypto";

/**
 * 채팅·알림 소켓의 사용자 확인. 방 이름은 클라이언트가 보낸 값이 아니라
 * 로그인 세션의 사용자로 서버가 정한다.
 */

/** passport.session() 다음에 둔다. 세션이 없는 연결은 받지 않는다. */
export const requireSocketUser = (socket, next) => {
  const user = socket.request?.user;
  if (!user?.academyId || !user?.userId) return next(new Error("unauthorized"));
  return next();
};

export const chatUserRoom = (user) => `chat:${user.academyId}:${user.userId}`;

export const notificationRoom = (user) => `${user.academyId}/${user.userId}`;

/** 클라이언트가 보낸 { roomId }의 소켓 방 이름. 글자가 아니면 null이고, 부른 쪽은 그 사건을 무시한다. */
export const chatRoomTarget = (data) =>
  typeof data?.roomId === "string" && data.roomId ? `room:${data.roomId}` : null;

/** 참여 중인, 살아 있는 채팅방만 들어갈 수 있다. findRoom은 { participants, isActive }를 돌려준다. */
export const canJoinChatRoom = async (user, roomId, findRoom) => {
  const id = String(roomId || "").trim();
  if (!user?._id || !/^[a-f0-9]{24}$/i.test(id)) return false;
  const room = await findRoom(user.academyId, id);
  if (!room || room.isActive === false) return false;
  return (room.participants || []).some(
    (person) => String(person?.user) === String(user._id)
  );
};

/** 입력 중 표시는 보낸 사람을 세션 값으로 덮어쓴다. */
export const typingPayload = (user, data = {}) => ({
  roomId: data.roomId,
  isTyping: data.isTyping === true,
  userId: user.userId,
  userName: user.userName,
});

/** 로그인 세션마다 하나. 로그아웃 때 그 세션의 소켓을 한 번에 끊는다. 세션 ID 원문은 방 이름에 넣지 않는다. */
export const sessionRoom = (sessionId) =>
  `session:${crypto.createHash("sha256").update(String(sessionId || "")).digest("hex").slice(0, 32)}`;

/** 채팅방 참여자 변화. 비활성 방은 아무도 남지 않는다. userId(로그인 아이디) 목록으로 돌려준다. */
export const chatRoomMembershipDiff = (beforeIds = [], room = {}) => {
  const before = new Set(beforeIds.map(String));
  const after = new Set(
    room.isActive === false ? [] : (room.participants || []).map((p) => String(p?.userId || "")).filter(Boolean)
  );
  return {
    added: [...after].filter((id) => !before.has(id)),
    removed: [...before].filter((id) => !after.has(id)),
  };
};
