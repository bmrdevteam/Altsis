import { answerAfter, cutTurnNext, waitForTurnAnswer } from "./turnRecovery";

const user = (content: string) => ({ role: "user" as const, content });
const bot = (content: string) => ({ role: "assistant" as const, content });

describe("끊긴 턴의 답 찾기(2026-12-11 5차 측정)", () => {
  test("보낸 말 뒤의 답을 찾고, 다시 보낸 같은 말은 마지막 것을 본다", () => {
    expect(answerAfter([user("표 만들어 줘"), bot("만들었습니다.")], "표 만들어 줘 ")?.content).toBe("만들었습니다.");
    expect(answerAfter([user("표 만들어 줘"), bot("예전 답"), user("표 만들어 줘")], "표 만들어 줘")).toBeNull();
    expect(answerAfter([user("다른 말"), bot("답")], "표 만들어 줘")).toBeNull();
  });

  test("작업 중이면 기다렸다가 저장된 답을 돌려준다", async () => {
    const states = [
      { messages: [user("표 만들어 줘")], status: "working" },
      { messages: [user("표 만들어 줘"), bot("만들었습니다.")], status: "idle" },
    ];
    let i = 0;
    const out = await waitForTurnAnswer(async () => states[Math.min(i++, 1)], "표 만들어 줘", { sleep: async () => {} });
    expect(out).toEqual({ row: bot("만들었습니다."), failed: false });
  });

  test("답 없이 작업이 끝났으면 실패로 본다", async () => {
    const out = await waitForTurnAnswer(async () => ({ messages: [user("표")], status: "error" }), "표", {
      sleep: async () => {},
    });
    expect(out).toEqual({ row: null, failed: true });
  });

  test("읽기 실패가 이어지면 정해진 횟수만 보고 멈춘다", async () => {
    let calls = 0;
    const out = await waitForTurnAnswer(
      async () => {
        calls += 1;
        throw new Error("offline");
      },
      "표",
      { tries: 3, sleep: async () => {} }
    );
    expect(out).toEqual({ row: null, failed: false });
    expect(calls).toBe(3);
  });

  test("중단 버튼을 누르면 기다리기를 멈춘다 (#736)", async () => {
    let calls = 0;
    const out = await waitForTurnAnswer(
      async () => {
        calls += 1;
        return { messages: [user("표")], status: "working" };
      },
      "표",
      { sleep: async () => {}, shouldStop: () => calls >= 2 }
    );
    expect(out).toEqual({ row: null, failed: false, stopped: true });
    expect(calls).toBe(2);
  });
});

describe("끊긴 턴 다음 할 일 (#736)", () => {
  const none = { row: null, failed: true };
  test("서버가 답 없이 끝낸 초안은 한 번만 다시 보낸다", () => {
    expect(cutTurnNext({ recovered: none, sideEffectFree: true, alreadyResent: false })).toBe("resend");
    expect(cutTurnNext({ recovered: none, sideEffectFree: true, alreadyResent: true })).toBe("fail");
  });
  test("무언가를 바꿀 수 있는 요청과 확인하지 못한 턴은 다시 보내지 않는다", () => {
    expect(cutTurnNext({ recovered: none, sideEffectFree: false, alreadyResent: false })).toBe("fail");
    expect(cutTurnNext({ recovered: { row: null, failed: false }, sideEffectFree: true, alreadyResent: false })).toBe("fail");
    expect(cutTurnNext({ recovered: { ...none, stopped: true }, sideEffectFree: true, alreadyResent: false })).toBe("fail");
  });
  test("저장된 답이 있으면 그 답을 쓴다", () => {
    expect(cutTurnNext({ recovered: { row: bot("답"), failed: false }, sideEffectFree: true, alreadyResent: false })).toBe("answer");
  });
});
