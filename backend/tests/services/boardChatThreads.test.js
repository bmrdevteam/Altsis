import {
  MAX_THREAD_REPLY_LENGTH,
  buildThreadReplyData,
  getThreadParentError,
  getThreadReplyError,
  nextThreadRepliers,
  roomUnreadQuery,
  sendThreadReplyPushes,
  serializeThreadMessage,
  threadFollowers,
} from "../../src/services/boardChatThreads.js";
import { canPinAsNotice } from "../../src/services/boardChatMessageEdit.js";
import { sendChatWebPushes } from "../../src/services/webPush.js";
import { signUrlForView } from "../../src/_s3/fileBucket.js";

jest.mock("../../src/services/webPush.js", () => ({ sendChatWebPushes: jest.fn() }));
jest.mock("../../src/_s3/fileBucket.js", () => ({ signUrlForView: jest.fn() }));

// jest.config의 resetMocks가 시험마다 구현을 지우므로 여기서 다시 단다
beforeEach(() => {
  sendChatWebPushes.mockImplementation(() => Promise.resolve());
  signUrlForView.mockImplementation((key) => `signed:${key}`);
});

const room = {
  _id: "room1",
  isGeneral: true,
  participants: [
    { user: "u1", userId: "a", userName: "김하늘" },
    { user: "u2", userId: "b", userName: "이바다" },
    { user: "u3", userId: "c", userName: "박구름", isMuted: true },
    { user: "u4", userId: "d", userName: "최나무" },
  ],
};
const parent = (over = {}) => ({
  _id: "p1",
  room: "room1",
  sender: "u2",
  content: "회의는 3시",
  messageType: "text",
  isDeleted: false,
  ...over,
});

describe("roomUnreadQuery", () => {
  it("counts others' live main messages after the last read, not thread replies", () => {
    const at = new Date("2026-12-17T00:00:00Z");
    expect(roomUnreadQuery("room1", "u1", at)).toEqual({
      room: "room1",
      sender: { $ne: "u1" },
      isDeleted: false,
      threadParent: null,
      createdAt: { $gt: at },
    });
    expect(roomUnreadQuery("room1", "u1")).not.toHaveProperty("createdAt");
  });
});

describe("getThreadParentError / getThreadReplyError", () => {
  it("opens a thread on a main message of the room", () => {
    expect(getThreadParentError(parent(), room)).toBeNull();
    expect(getThreadReplyError({ parent: parent(), room, content: "좋아요" })).toBeNull();
  });

  it("refuses missing, other-room, reply and system messages", () => {
    expect(getThreadParentError(null, room).status).toBe(404);
    expect(getThreadParentError(parent({ room: "room2" }), room).status).toBe(403);
    expect(getThreadParentError(parent({ threadParent: "p0" }), room).status).toBe(400);
    expect(getThreadParentError(parent({ messageType: "system" }), room).status).toBe(400);
  });

  it("shows a deleted message's thread but takes no new replies", () => {
    expect(getThreadParentError(parent({ isDeleted: true }), room)).toBeNull();
    expect(getThreadReplyError({ parent: parent({ isDeleted: true }), room, content: "네" }).status).toBe(403);
  });

  it("needs some text within the length limit", () => {
    expect(getThreadReplyError({ parent: parent(), room, content: "  " }).status).toBe(400);
    expect(getThreadReplyError({ parent: parent(), room, content: 3 }).status).toBe(400);
    expect(
      getThreadReplyError({ parent: parent(), room, content: "가".repeat(MAX_THREAD_REPLY_LENGTH + 1) }).status
    ).toBe(400);
  });
});

describe("buildThreadReplyData", () => {
  it("makes a trimmed text reply that points at the parent", () => {
    const now = new Date("2026-12-17T01:00:00Z");
    const data = buildThreadReplyData({
      room,
      parent: parent(),
      user: { _id: "u1", userId: "a", userName: "김하늘", profile: "p.png" },
      content: "  저도 갈게요 ",
      now,
    });
    expect(data).toEqual({
      room: "room1",
      threadParent: "p1",
      sender: "u1",
      senderId: "a",
      senderName: "김하늘",
      senderProfile: "p.png",
      content: "저도 갈게요",
      messageType: "text",
      readBy: [{ user: "u1", readAt: now }],
    });
  });
});

describe("serializeThreadMessage", () => {
  it("hides deleted content and signs attachments", () => {
    expect(serializeThreadMessage("acad", { content: "x", isDeleted: true, attachment: { key: "k" } })).toMatchObject({
      content: "삭제된 메시지입니다",
      messageType: "text",
      reactions: [],
    });
    expect(serializeThreadMessage("acad", { content: "[파일]", attachment: { key: "acad/chat/room1/1.png" } }).attachment.url).toBe("signed:acad/chat/room1/1.png");
  });
});

describe("nextThreadRepliers", () => {
  it("이번 답글 쓴 사람을 맨 앞에 두고 겹치면 앞으로 옮기며 3명까지만 둔다", () => {
    expect(nextThreadRepliers(undefined, "a")).toEqual(["a"]);
    expect(nextThreadRepliers(["b", "a", "c"], "a")).toEqual(["a", "b", "c"]);
    expect(nextThreadRepliers(["b", "c", "d"], "a")).toEqual(["a", "b", "c"]);
  });
});

describe("threadFollowers", () => {
  it("is the parent author and earlier repliers still in the room, minus the sender", () => {
    const list = threadFollowers(room, ["u2", "u3", "u1", "gone"], "u1");
    expect(list.map((p) => p.user)).toEqual(["u2", "u3"]);
  });
});

describe("sendThreadReplyPushes", () => {
  it("pushes mentions and unmuted followers, never the rest of the room", () => {
    sendThreadReplyPushes({
      academyId: "ac",
      board: { _id: "b1", name: "개발팀" },
      room,
      sender: { _id: "u1", userName: "김하늘" },
      followers: threadFollowers(room, ["u2", "u3"], "u1"),
      content: "@최나무 확인 부탁해요",
    });
    expect(sendChatWebPushes).toHaveBeenCalledTimes(2);
    const [mention, thread] = sendChatWebPushes.mock.calls.map((c) => c[0]);
    expect(mention.title("ko")).toContain("언급");
    expect(mention.recipients).toEqual([{ user: "u4", userId: "d" }]);
    expect(thread.title("ko")).toBe("김하늘님의 스레드 답글 · 개발팀");
    expect(thread.recipients).toEqual([{ user: "u2", userId: "b" }]);
  });
});

describe("canPinAsNotice", () => {
  it("does not pin a thread reply", () => {
    expect(canPinAsNotice(parent(), room)).toBe(true);
    expect(canPinAsNotice(parent({ threadParent: "p0" }), room)).toBe(false);
  });
});
