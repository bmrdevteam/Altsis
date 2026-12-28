/** 「멈추기」: 도는 턴의 모델 호출을 끊고, 끊기기만 한 턴은 끝까지 돈다. */
import { isTurnStopped, onTurnStop, runStoppable, stopTurn, throwIfStopped, turnSignal } from "../../src/services/turnStop.js";
import { generateText } from "../../src/services/aiProvider.js";

const TURN = { userId: "u1", turnId: "turn-0001" };
const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
});

test("멈추면 기다리던 모델 호출이 바로 끝나고, 그 턴은 모델을 더 부르지 않는다", async () => {
  global.fetch = jest.fn((_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
  }));
  const ask = () => generateText({ provider: "openai", apiKey: "k", model: "gpt-4o", messages: [{ role: "user", content: "안녕" }] });
  const idle = jest.fn();
  const turn = runStoppable(TURN, async () => {
    onTurnStop(idle);
    await expect(ask()).rejects.toMatchObject({ code: "TURN_STOPPED" });
    await expect(ask()).rejects.toMatchObject({ code: "TURN_STOPPED" });
    return isTurnStopped();
  });
  await new Promise((resolve) => setTimeout(resolve, 5));
  expect(await stopTurn(TURN)).toBe(true);
  expect(await turn).toBe(true);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(idle).toHaveBeenCalledTimes(1);
});

test("대화가 정해지기 전에 멈췄으면 정해지는 대로 푼다", async () => {
  const idle = jest.fn();
  await runStoppable(TURN, async () => {
    await stopTurn(TURN);
    onTurnStop(idle);
    expect(throwIfStopped).toThrow();
  });
  expect(idle).toHaveBeenCalledTimes(1);
});

test("남의 턴과 끝난 턴은 멈추지 못한다", async () => {
  await runStoppable(TURN, async () => {
    expect(await stopTurn({ ...TURN, userId: "u2" })).toBe(false);
    expect(turnSignal().aborted).toBe(false);
  });
  expect(await stopTurn(TURN)).toBe(false);
});

test("턴 id가 없으면 전과 같이 돈다", async () => {
  expect(await runStoppable({ userId: "u1" }, async () => turnSignal())).toBeUndefined();
});
