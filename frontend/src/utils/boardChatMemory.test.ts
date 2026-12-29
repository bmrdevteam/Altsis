import { setStorageAccount } from "./accountStorage";
import { boardChatDraft, lastBoardChatRoom, rememberBoardChatDraft, rememberBoardChatRoom } from "./boardChatMemory";

beforeEach(() => {
  sessionStorage.clear();
  setStorageAccount("a");
});
afterEach(() => setStorageAccount(null));

test("보드마다 마지막 방, 방마다 쓰던 글을 기억한다(#2584)", () => {
  rememberBoardChatRoom("b1", "team");
  rememberBoardChatDraft("team", "쓰던 글");
  expect(lastBoardChatRoom("b1")).toBe("team");
  expect(boardChatDraft("team")).toBe("쓰던 글");
  rememberBoardChatDraft("team", "");
  expect(boardChatDraft("team")).toBe("");
});

test("같은 창에서 다른 사람이 로그인하면 앞사람이 쓰던 글이 나오지 않고, 돌아오면 이어진다", () => {
  rememberBoardChatRoom("b1", "team");
  rememberBoardChatDraft("team", "쓰던 글");
  setStorageAccount("b");
  expect(lastBoardChatRoom("b1")).toBe("");
  expect(boardChatDraft("team")).toBe("");
  setStorageAccount("a");
  expect(boardChatDraft("team")).toBe("쓰던 글");
});
