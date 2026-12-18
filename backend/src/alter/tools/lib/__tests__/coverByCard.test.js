import { coverByCard } from "../afterSaveSteps.js";

const step = (n, tool) => ({ n, tool, purpose: `단계 ${n}`, status: "pending" });

describe("묶음 카드에 담긴 쓰기가 앞 계획 단계를 가져간다(#1916)", () => {
  it("담긴 단계를 끝난 것으로 적고 남은 단계는 둔다", () => {
    const ctx = { writeTurn: { plan: { steps: [step(1, "manage_event"), step(2, "comment_post")] } } };
    coverByCard(ctx, { toolName: "manage_event" });
    expect(ctx.writeTurn.plan.steps.map((one) => one.status)).toEqual(["done", "pending"]);
  });
  it("남은 단계가 없으면 계획을 떼어 이번 쓰기의 남은 일이 붙게 한다", () => {
    const ctx = { writeTurn: { plan: { steps: [step(1, "manage_event")] } } };
    coverByCard(ctx, { toolName: "manage_event" });
    expect(ctx.writeTurn.plan).toBeUndefined();
  });
  it("이어 하는 턴·따로 승인 계획은 건드리지 않는다", () => {
    const plan = { steps: [step(1, "manage_event")] };
    const resumed = { writeTurn: { plan, planRef: { cardId: "c1", n: 1 } } };
    const separate = { writeTurn: { plan, separate: true } };
    coverByCard(resumed, { toolName: "manage_event" });
    coverByCard(separate, { toolName: "manage_event" });
    expect(resumed.writeTurn.plan).toBe(plan);
    expect(separate.writeTurn.plan).toBe(plan);
  });
});
