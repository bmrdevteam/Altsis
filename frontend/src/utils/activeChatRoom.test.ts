import { isChatRoomOpen, markChatRoomOpen } from "./activeChatRoom";

describe("activeChatRoom", () => {
  beforeAll(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
  });

  it("연 방만 열린 것으로 보고, 닫으면 지운다", () => {
    const close = markChatRoomOpen("r1");
    expect(isChatRoomOpen("r1")).toBe(true);
    expect(isChatRoomOpen("r2")).toBe(false);
    const closeAgain = markChatRoomOpen("r1");
    close();
    expect(isChatRoomOpen("r1")).toBe(true);
    closeAgain();
    expect(isChatRoomOpen("r1")).toBe(false);
  });
});
