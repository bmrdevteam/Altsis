import { act, renderHook } from "@testing-library/react";
import { TChatRoom } from "types/chat";
import { directPartnerOf, directUnreadByUser, publishDirectChats, useDirectChats } from "./directChats";

const room = (id: string, users: string[], extra: Partial<TChatRoom> = {}): TChatRoom => ({
  _id: id,
  type: "direct",
  participants: users.map((user) => ({ user, userId: user, userName: user, joinedAt: "" })),
  isActive: true,
  createdAt: "",
  updatedAt: "",
  ...extra,
});

describe("directChats", () => {
  afterEach(() => act(() => publishDirectChats()));

  it("1:1 방에서만 상대를 찾는다", () => {
    expect(directPartnerOf(room("r1", ["me", "a"]), "me")?.user).toBe("a");
    expect(directPartnerOf(room("r2", ["me", "a"], { type: "group" }), "me")).toBeUndefined();
    expect(directPartnerOf(null, "me")).toBeUndefined();
  });

  it("상대마다 안 읽은 수를 모으고, 보드·모둠 방과 다 읽은 방은 뺀다", () => {
    expect(
      directUnreadByUser(
        [
          room("r1", ["me", "a"], { unreadCount: 2 }),
          room("r2", ["b", "me"], { unreadCount: 0 }),
          room("r3", ["me", "c"], { type: "group", unreadCount: 5 }),
        ],
        "me"
      )
    ).toEqual({ a: 2 });
  });

  it("알린 값을 화면이 받는다", () => {
    const { result } = renderHook(() => useDirectChats());
    expect(result.current).toEqual({ unread: {}, openUser: null });
    act(() => publishDirectChats({ unread: { a: 1 }, openUser: "a" }));
    expect(result.current).toEqual({ unread: { a: 1 }, openUser: "a" });
  });
});
