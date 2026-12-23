import { boardChatDraft, lastBoardChatRoom, rememberBoardChatDraft, rememberBoardChatRoom } from "./boardChatMemory";

test("보드마다 마지막 방, 방마다 쓰던 글을 기억한다(#2584)", () => {
  rememberBoardChatRoom("b1", "team");
  rememberBoardChatDraft("team", "쓰던 글");
  expect(lastBoardChatRoom("b1")).toBe("team");
  expect(boardChatDraft("team")).toBe("쓰던 글");
  rememberBoardChatDraft("team", "");
  expect(boardChatDraft("team")).toBe("");
});
