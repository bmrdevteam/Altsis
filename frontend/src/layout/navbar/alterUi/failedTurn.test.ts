import { failedTurnConversationId } from "./failedTurn";

describe("failedTurnConversationId(#746)", () => {
  test("서버 오류로 끝난 턴은 서버가 만든 대화를 이어 쓴다", () => {
    const err = Object.assign(new Error("실패"), { serverError: true, conversationId: "c1" });
    expect(failedTurnConversationId(err)).toBe("c1");
  });

  test("연결이 끊긴 경우와 id가 없는 경우는 여기서 다루지 않는다", () => {
    expect(failedTurnConversationId(Object.assign(new Error("cut"), { conversationId: "c1" }))).toBeNull();
    expect(failedTurnConversationId(Object.assign(new Error("x"), { serverError: true }))).toBeNull();
    expect(failedTurnConversationId(null)).toBeNull();
  });
});
