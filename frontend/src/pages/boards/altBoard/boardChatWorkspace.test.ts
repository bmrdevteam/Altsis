import { TChatMessage } from "types/chat";
import {
  activeMentionQuery,
  firstUnreadMessageId,
  insertMention,
  isQuietNewMessage,
  mentionsName,
  roomBadgeCount,
  boardBadgeTotal,
} from "./boardChatWorkspace";

const msg = (id: string, sender: string, at: string, extra = {}) =>
  ({
    _id: id,
    room: "r",
    sender,
    senderId: sender,
    senderName: sender,
    content: "",
    messageType: "text",
    createdAt: at,
    ...extra,
  } as unknown as TChatMessage);

describe("mentions", () => {
  it("finds the @query being typed at the end", () => {
    expect(activeMentionQuery("안녕 @김")).toBe("김");
    expect(activeMentionQuery("@")).toBe("");
    expect(activeMentionQuery("메일@주소")).toBeNull();
    expect(activeMentionQuery("@김하늘 확인")).toBeNull();
  });

  it("replaces the @query with the picked name", () => {
    expect(insertMention("자료 @김", "김하늘")).toBe("자료 @김하늘 ");
  });

  it("matches only the whole name", () => {
    expect(mentionsName("@김하늘 확인", "김하늘")).toBe(true);
    expect(mentionsName("@김하늘님", "김하늘")).toBe(true);
    expect(mentionsName("@김하늘별", "김하늘")).toBe(false);
  });
});

describe("firstUnreadMessageId", () => {
  const list = [
    msg("1", "other", "2026-12-15T01:00:00Z"),
    msg("2", "me", "2026-12-15T02:00:00Z"),
    msg("3", "other", "2026-12-15T02:00:00Z", { messageType: "system" }),
    msg("4", "other", "2026-12-15T03:00:00Z"),
  ];

  it("returns the first message from someone else after last read", () => {
    expect(firstUnreadMessageId(list, "me", "2026-12-15T01:30:00Z")).toBe("4");
  });

  it("returns null when everything was read or nothing is known", () => {
    expect(firstUnreadMessageId(list, "me", "2026-12-15T04:00:00Z")).toBeNull();
    expect(firstUnreadMessageId(list, "me", undefined)).toBeNull();
  });
});

describe("muted rooms", () => {
  it("leaves muted rooms out of badge totals", () => {
    expect(roomBadgeCount({ unreadCount: 4 })).toBe(4);
    expect(roomBadgeCount({ unreadCount: 4, isMuted: true })).toBe(0);
    expect(roomBadgeCount({})).toBe(0);
  });

  it("stays quiet for muted rooms unless I am mentioned", () => {
    expect(isQuietNewMessage({ muted: true, message: { content: "안녕" } }, "김하늘")).toBe(true);
    expect(
      isQuietNewMessage({ muted: true, message: { content: "@김하늘 확인" } }, "김하늘")
    ).toBe(false);
    expect(isQuietNewMessage({ muted: false, message: { content: "안녕" } }, "김하늘")).toBe(false);
    expect(isQuietNewMessage({}, "김하늘")).toBe(false);
  });
});

test("boardBadgeTotal adds unread counts but leaves muted rooms out", () => {
  expect(
    boardBadgeTotal([
      { unreadCount: 3 },
      { unreadCount: 5, isMuted: true },
      { unreadCount: undefined },
      { unreadCount: 2, isMuted: false },
    ])
  ).toBe(5);
});
