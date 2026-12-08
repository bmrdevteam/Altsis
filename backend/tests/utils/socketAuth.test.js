import {
  canJoinChatRoom,
  chatUserRoom,
  notificationRoom,
  requireSocketUser,
  typingPayload,
} from "../../src/utils/socketAuth.js";

const me = { _id: "507f1f77bcf86cd799439011", academyId: "demo", userId: "teacher1", userName: "김교사" };
const roomId = "507f1f77bcf86cd799439099";

describe("chat and notification socket auth", () => {
  test("a connection without a logged-in session is refused", () => {
    const next = jest.fn();
    requireSocketUser({ request: {} }, next);
    expect(next.mock.calls[0][0]).toBeInstanceOf(Error);
    const ok = jest.fn();
    requireSocketUser({ request: { user: me } }, ok);
    expect(ok).toHaveBeenCalledWith();
  });

  test("rooms come from the session user, not from what the client sends", () => {
    expect(chatUserRoom(me)).toBe("chat:demo:teacher1");
    expect(notificationRoom(me)).toBe("demo/teacher1");
  });

  test("only participants of an active room can join it", async () => {
    const room = { isActive: true, participants: [{ user: me._id }] };
    expect(await canJoinChatRoom(me, roomId, async () => room)).toBe(true);
    const other = { ...me, _id: "507f1f77bcf86cd799439012" };
    expect(await canJoinChatRoom(other, roomId, async () => room)).toBe(false);
    expect(await canJoinChatRoom(me, roomId, async () => ({ ...room, isActive: false }))).toBe(false);
    expect(await canJoinChatRoom(me, roomId, async () => null)).toBe(false);
    expect(await canJoinChatRoom(me, "not-an-id", async () => room)).toBe(false);
  });

  test("typing shows the session user even if the client claims someone else", () => {
    const out = typingPayload(me, { roomId, userId: "admin", userName: "관리자", isTyping: true });
    expect(out).toEqual({ roomId, isTyping: true, userId: "teacher1", userName: "김교사" });
  });
});
