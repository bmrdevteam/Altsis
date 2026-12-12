import { agentHistoryWindow, cardOutcomeLine } from "./historyWindow";

const row = (i: number, content = `말 ${i}`) => ({ role: i % 2 ? "assistant" : "user", content });

describe("에이전트 기록 창 (#718)", () => {
  test("창 안이면 그대로, 오래된 말만 줄인다", () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(i, "가".repeat(i === 0 ? 900 : 10)));
    const out = agentHistoryWindow(rows);
    expect(out).toHaveLength(12);
    expect(out[0].content.length).toBe(400);
    expect(out[11].content).toBe("가".repeat(10));
  });

  test("창을 넘으면 빠진 말 수를 맨 앞에 적는다", () => {
    const rows = Array.from({ length: 25 }, (_, i) => row(i));
    const out = agentHistoryWindow(rows);
    expect(out).toHaveLength(20);
    expect(out[0].content).toMatch(/앞쪽 말 6개는 기록에 넣지 못했습니다/);
    expect(out[1].content).toBe("말 6");
    expect(out[19].content).toBe("말 24");
  });

  test("카드를 어떻게 했는지 적는다", () => {
    expect(cardOutcomeLine({ id: "c1", stage: "before_apply", status: "cancelled" })).toMatch(/취소함/);
    expect(cardOutcomeLine({ id: "c1", stage: "before_apply", status: "consumed" })).toMatch(/눌러 반영함/);
    expect(cardOutcomeLine({ id: "c1", stage: "before_apply", expiresAt: "2000-01-01T00:00:00Z" })).toMatch(/기한이 지남/);
    expect(cardOutcomeLine({ id: "c1", stage: "before_apply" })).toMatch(/아직 누르지 않음/);
    expect(cardOutcomeLine(null)).toBe("");
  });
});
