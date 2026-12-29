import {
  MAX_EDIT_LENGTH,
  buildRoomNotice,
  canPinAsNotice,
  dropNoticeOfDeletedMessage,
  getEditError,
  messagePreview,
  syncLastMessageWithEdit,
  syncNoticeWithMessage,
} from "../../src/services/boardChatMessageEdit.js";

const room = { _id: "room1" };
const textMessage = (over = {}) => ({
  _id: "m1",
  room: "room1",
  sender: "u1",
  senderName: "김하늘",
  content: "회의는 3시",
  messageType: "text",
  isDeleted: false,
  createdAt: new Date("2026-12-16T01:00:00Z"),
  ...over,
});

describe("getEditError", () => {
  it("lets the sender edit their own text message", () => {
    expect(
      getEditError({ message: textMessage(), room, userId: "u1", content: "회의는 4시" })
    ).toBeNull();
  });

  it("refuses someone else's, deleted, file or other-room messages", () => {
    const base = { room, userId: "u1", content: "고침" };
    expect(getEditError({ ...base, message: textMessage({ sender: "u2" }) }).status).toBe(403);
    expect(getEditError({ ...base, message: textMessage({ isDeleted: true }) }).status).toBe(403);
    expect(getEditError({ ...base, message: textMessage({ messageType: "file" }) }).status).toBe(403);
    expect(getEditError({ ...base, message: textMessage({ room: "room2" }) }).status).toBe(403);
    expect(getEditError({ ...base, message: null }).status).toBe(403);
  });

  it("needs a non-empty body within the limit", () => {
    const base = { message: textMessage(), room, userId: "u1" };
    expect(getEditError({ ...base, content: "   " }).message).toBe("CONTENT_REQUIRED");
    expect(getEditError({ ...base, content: undefined }).message).toBe("CONTENT_REQUIRED");
    expect(
      getEditError({ ...base, content: "가".repeat(MAX_EDIT_LENGTH + 1) }).message
    ).toBe("CONTENT_INVALID");
  });
});

describe("room notice", () => {
  it("builds a notice from a message and who pinned it", () => {
    const now = new Date("2026-12-16T02:00:00Z");
    const notice = buildRoomNotice(textMessage(), { _id: "u9", userName: "관리자" }, now);
    expect(notice).toEqual({
      message: "m1",
      content: "회의는 3시",
      messageType: "text",
      senderName: "김하늘",
      sentAt: new Date("2026-12-16T01:00:00Z"),
      pinnedBy: "u9",
      pinnedByName: "관리자",
      pinnedAt: now,
    });
  });

  it("only pins live messages of that room", () => {
    expect(canPinAsNotice(textMessage(), room)).toBe(true);
    expect(canPinAsNotice(textMessage({ isDeleted: true }), room)).toBe(false);
    expect(canPinAsNotice(textMessage({ messageType: "system" }), room)).toBe(false);
    expect(canPinAsNotice(textMessage({ room: "room2" }), room)).toBe(false);
    expect(canPinAsNotice(null, room)).toBe(false);
  });

  it("shows files and pictures as a short label", () => {
    expect(messagePreview(textMessage({ messageType: "image" }))).toBe("[이미지]");
    expect(
      messagePreview(textMessage({ messageType: "file", attachment: { fileName: "안내.pdf" } }))
    ).toBe("[파일] 안내.pdf");
  });

  it("follows edits and comes down when the message is deleted", () => {
    const pinnedRoom = { notice: { message: "m1", content: "회의는 3시" } };
    expect(syncNoticeWithMessage(pinnedRoom, textMessage({ content: "회의는 4시" }))).toBe(true);
    expect(pinnedRoom.notice.content).toBe("회의는 4시");
    expect(syncNoticeWithMessage(pinnedRoom, textMessage({ _id: "m2" }))).toBe(false);
    expect(syncNoticeWithMessage(pinnedRoom, textMessage({ isDeleted: true }))).toBe(true);
    expect(pinnedRoom.notice).toBeNull();
    expect(syncNoticeWithMessage({ notice: null }, textMessage())).toBe(false);
  });
});

describe("syncLastMessageWithEdit", () => {
  it("updates the list preview only for the latest message", () => {
    const target = { lastMessage: { content: "회의는 3시" } };
    expect(syncLastMessageWithEdit(target, textMessage({ content: "회의는 4시" }), "m1")).toBe(true);
    expect(target.lastMessage.content).toBe("회의는 4시");
    expect(syncLastMessageWithEdit(target, textMessage({ content: "다른 글" }), "m2")).toBe(false);
    expect(target.lastMessage.content).toBe("회의는 4시");
  });
});

describe("dropNoticeOfDeletedMessage", () => {
  const makeIo = () => {
    const sent = [];
    return {
      sent,
      to: (channel) => ({ emit: (event, payload) => sent.push({ channel, event, payload }) }),
    };
  };

  test("지운 메시지가 공지면 공지를 내리고 방 사람 모두에게 알린다", async () => {
    const save = jest.fn();
    const target = {
      _id: "room1",
      notice: { message: "m1", content: "회의는 3시" },
      participants: [{ userId: "kim" }, { userId: "lee" }],
      save,
    };
    const ioChat = makeIo();
    const dropped = await dropNoticeOfDeletedMessage({
      ioChat,
      academyId: "a1",
      room: target,
      message: textMessage({ isDeleted: true }),
    });
    expect(dropped).toBe(true);
    expect(target.notice).toBeNull();
    expect(save).toHaveBeenCalled();
    const notices = ioChat.sent.filter((s) => s.event === "room_notice");
    expect(notices.map((s) => s.channel)).toEqual(["chat:a1:kim", "chat:a1:lee"]);
    expect(notices[0].payload).toEqual({ room: "room1", notice: null });
  });

  test("다른 메시지를 지우면 공지는 그대로 둔다", async () => {
    const save = jest.fn();
    const target = { _id: "room1", notice: { message: "m9" }, participants: [], save };
    const dropped = await dropNoticeOfDeletedMessage({
      ioChat: makeIo(),
      academyId: "a1",
      room: target,
      message: textMessage({ isDeleted: true }),
    });
    expect(dropped).toBe(false);
    expect(target.notice).toEqual({ message: "m9" });
    expect(save).not.toHaveBeenCalled();
  });
});
