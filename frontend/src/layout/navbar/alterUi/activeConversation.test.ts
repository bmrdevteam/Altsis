import {
  chooseConversationToRestore,
  conversationPicks,
  conversationOpenError,
  readActiveConversation,
  shouldForgetStoredConversation,
  writeActiveConversation,
} from "./activeConversation";

describe("active alter conversation", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test("remembers the open conversation for the same user and school", () => {
    writeActiveConversation("user-1", "school-1", "conv-9");
    expect(readActiveConversation("user-1", "school-1")?.conversationId).toBe("conv-9");
    expect(readActiveConversation("user-2", "school-1")).toBeNull();
  });

  test("each school keeps its own conversation (#707)", () => {
    writeActiveConversation("user-1", "school-1", "conv-a");
    writeActiveConversation("user-1", "school-2", "conv-b");
    expect(readActiveConversation("user-1", "school-1")?.conversationId).toBe("conv-a");
    expect(readActiveConversation("user-1", "school-2")?.conversationId).toBe("conv-b");
  });

  test("an explicit new chat is not replaced by the server id", () => {
    writeActiveConversation("user-1", "school-1", null);
    const stored = readActiveConversation("user-1", "school-1");
    expect(chooseConversationToRestore(stored, "server-conv")).toBeNull();
  });

  test("without a local row, the server id is restored", () => {
    expect(chooseConversationToRestore(null, "server-conv")).toBe("server-conv");
    expect(chooseConversationToRestore(null, "")).toBeNull();
  });

  test("broken storage is ignored", () => {
    localStorage.setItem("altsis.alterActiveConversation", "{");
    expect(readActiveConversation("user-1", "school-1")).toBeNull();
  });
});

describe("conversationOpenError", () => {
  test("a deleted conversation says so instead of a generic failure", () => {
    expect(conversationOpenError(404)).toContain("지워졌거나 찾을 수 없는 대화입니다.");
    expect(conversationOpenError(500)).toBe("대화를 불러오지 못했습니다.");
    expect(conversationOpenError(403)).toBe("대화를 불러오지 못했습니다.");
  });
});

describe("shouldForgetStoredConversation", () => {
  test("a deleted conversation with nothing to open instead is forgotten", () => {
    expect(shouldForgetStoredConversation("missing", null)).toBe(true);
    expect(shouldForgetStoredConversation("missing", "missing")).toBe(true);
    expect(shouldForgetStoredConversation("missing", "failed")).toBe(true);
  });

  test("a passing failure, or a fallback that opened, keeps the stored row", () => {
    expect(shouldForgetStoredConversation("failed", null)).toBe(false);
    expect(shouldForgetStoredConversation("failed", "failed")).toBe(false);
    expect(shouldForgetStoredConversation("missing", "opened")).toBe(false);
  });
});

describe("conversationPicks(#707)", () => {
  test("지난 대화를 불러오는 사이 「새 대화」를 누르면 불러온 대화를 버린다", () => {
    const picks = conversationPicks();
    const restoring = picks.take();
    picks.take(); // 새 대화
    expect(picks.isLatest(restoring)).toBe(false);
  });

  test("다른 선택이 없으면 불러온 대화를 그대로 연다", () => {
    const picks = conversationPicks();
    const before = picks.latest();
    const ticket = picks.take();
    expect(picks.isLatest(ticket)).toBe(true);
    expect(picks.latest()).toBe(before + 1);
  });
});
