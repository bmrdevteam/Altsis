import { chatTagRoomId, notificationTag } from "./pushTray";

describe("pushTray", () => {
  it("채팅 태그에서 방 id를 꺼낸다", () => {
    expect(chatTagRoomId("chatMessage:room1")).toBe("room1");
    expect(chatTagRoomId("chatMessage:board:b1:room2")).toBe("room2");
    expect(chatTagRoomId("altFormApprovalRequest:altSheetRow:x")).toBeNull();
  });

  it("알림 태그는 서버 규칙과 같다", () => {
    expect(
      notificationTag({
        _id: "n1",
        notificationType: "boardPost",
        relatedEntity: { type: "post", id: "p1" },
      })
    ).toBe("boardPost:post:p1");
    expect(notificationTag({ _id: "n2", notificationType: "x" })).toBe("x:n2");
  });
});
