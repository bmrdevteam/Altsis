import { boardTabFromUrl, shouldSyncBoardTab } from "./useBoardTabFromUrl";

describe("boardTabFromUrl", () => {
  it("reads an encoded hash tab", () => {
    expect(boardTabFromUrl(`#${encodeURIComponent("채팅")}`, "")).toBe("채팅");
  });

  it("treats a chat deep link without a hash as the chat tab", () => {
    expect(boardTabFromUrl("", "?boardChatRoom=abc")).toBe("채팅");
  });

  it("returns an empty tab when the address names none", () => {
    expect(boardTabFromUrl("", "?form=1")).toBe("");
  });

  it("keeps a hash it cannot decode as written", () => {
    expect(boardTabFromUrl("#%E0%A4%A", "")).toBe("%E0%A4%A");
  });
});

describe("shouldSyncBoardTab", () => {
  it("syncs when the address opens chat without a tab press", () => {
    expect(shouldSyncBoardTab("채팅", "")).toBe(true);
    expect(shouldSyncBoardTab("채팅", "문서")).toBe(true);
  });

  it("syncs when the address leaves chat", () => {
    expect(shouldSyncBoardTab("문서", "채팅")).toBe(true);
  });

  it("does not reload other tabs on first open or after a press", () => {
    expect(shouldSyncBoardTab("활동", "")).toBe(false);
    expect(shouldSyncBoardTab("문서", "활동")).toBe(false);
    expect(shouldSyncBoardTab("채팅", "채팅")).toBe(false);
  });
});
