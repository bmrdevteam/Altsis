import { boardTabFromUrl, shouldSyncBoardTab } from "./useBoardTabFromUrl";

describe("boardTabFromUrl", () => {
  it("reads an encoded hash tab", () => {
    expect(boardTabFromUrl(`#${encodeURIComponent("채팅")}`, "")).toBe("chat");
    expect(boardTabFromUrl("#chat", "")).toBe("chat");
    expect(boardTabFromUrl(`#${encodeURIComponent("문서")}`, "")).toBe("docs");
  });

  it("treats a chat deep link without a hash as the chat tab", () => {
    expect(boardTabFromUrl("", "?boardChatRoom=abc")).toBe("chat");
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
    expect(shouldSyncBoardTab("chat", "")).toBe(true);
    expect(shouldSyncBoardTab("chat", "docs")).toBe(true);
  });

  it("syncs when the address leaves chat", () => {
    expect(shouldSyncBoardTab("docs", "chat")).toBe(true);
  });

  it("does not reload other tabs on first open or after a press", () => {
    expect(shouldSyncBoardTab("activities", "")).toBe(false);
    expect(shouldSyncBoardTab("docs", "activities")).toBe(false);
    expect(shouldSyncBoardTab("chat", "chat")).toBe(false);
  });
});
