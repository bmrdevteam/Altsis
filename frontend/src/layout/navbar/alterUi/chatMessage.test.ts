import { storedRowToMessage } from "./chatMessage";

describe("storedRowToMessage (저장된 메시지 → 말풍선)", () => {
  it("답에 저장된 생각 과정을 되살린다", () => {
    const msg = storedRowToMessage({
      _id: "m1",
      role: "assistant",
      content: "확인했습니다.",
      thinking: ["명단 찾는 중...", "명단 찾는 중...", "명단: 3명"],
    });
    expect(msg.thinking).toEqual(["명단 찾는 중...", "명단: 3명"]);
  });

  it("생각 과정이 없는 예전 답과 사용자 말에는 붙이지 않는다", () => {
    expect(storedRowToMessage({ _id: "m2", role: "assistant", content: "예전 답" }).thinking).toBeUndefined();
    expect(storedRowToMessage({ _id: "m3", role: "user", content: "질문", thinking: ["x"] }).thinking).toBeUndefined();
  });

  it("답에 쓴 Alt를 되살리고, 예전 답에는 붙이지 않는다", () => {
    expect(storedRowToMessage({ _id: "m4", role: "assistant", content: "답", altTokens: 24000 }).altTokens).toBe(24000);
    expect(storedRowToMessage({ _id: "m5", role: "assistant", content: "예전 답" }).altTokens).toBeUndefined();
  });
});
