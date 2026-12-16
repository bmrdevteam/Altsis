const saved = [];
jest.mock("../../../skills/confirmationStore.js", () => ({
  setPlan: async (academyId, id, plan) => {
    saved.push({ academyId, id, plan });
    return true;
  },
}));

import { deferAsSeparate, keepFlags, quoteFor, stepsOf, wantsSeparateCards } from "../separateCards.js";

const own = "보드에 글 두 개를 써 줘. 1) '[뮤즈] 첫 글' 비공개로 2) '[뮤즈] 둘째 글' 비공개로. 각 단계는 따로 승인할 수 있게 해 줘.";
const kindOf = (name) => (name === "write_post" ? "write" : null);
const firstPlan = { steps: [{ tool: "write_post", purpose: "첫 글 쓰기", quote: "'[뮤즈] 첫 글' 비공개로", show: true }] };

describe("단계마다 따로 승인 (#1364)", () => {
  beforeEach(() => saved.splice(0));

  test("따로 승인하라는 말을 알아본다", () => {
    expect(wantsSeparateCards(own)).toBe(true);
    expect(wantsSeparateCards("두 글을 써 줘")).toBe(false);
  });

  test("입력의 제목이 든 사용자 말 조각을 quote로", () => {
    expect(quoteFor(own, { title: "[뮤즈] 둘째 글", board: "507f1f77bcf86cd799439011" })).toContain("둘째 글");
    expect(quoteFor(own, { title: "말에 없는 제목" })).toBe("");
  });

  test("둘째 쓰기는 첫 카드의 남은 단계로 붙고 첫 턴 입력을 같이 둔다", async () => {
    const ctx = { academyId: "acad", userMessage: own, writeTurn: { issued: true, cardId: "card-1", plan: firstPlan } };
    const item = { summary: "「[뮤즈] 둘째 글」을 비공개 초안으로 올립니다.", input: { action: "create", title: "[뮤즈] 둘째 글" } };
    const out = await deferAsSeparate(ctx, { name: "write_post" }, item, kindOf);
    expect(out.readOnly).toBe(true);
    expect(saved).toHaveLength(1);
    const steps = saved[0].plan.steps;
    expect(steps).toHaveLength(2);
    expect(steps[0].show).toBe(true);
    expect(steps[1]).toEqual(expect.objectContaining({ tool: "write_post", fresh: true, input: item.input, status: "pending" }));
    expect(ctx.writeTurn.separate).toBe(1);
  });

  test("카드가 없거나 이어 하는 턴이면 붙이지 않는다", async () => {
    const item = { summary: "둘째", input: { title: "[뮤즈] 둘째 글" } };
    expect(await deferAsSeparate({ userMessage: own, writeTurn: { issued: false } }, { name: "write_post" }, item, kindOf)).toBeNull();
    expect(await deferAsSeparate({ userMessage: own, writeTurn: { issued: true, cardId: "c", planRef: "p" } }, { name: "write_post" }, item, kindOf)).toBeNull();
    expect(saved).toHaveLength(0);
  });

  test("다시 만든 계획에 앞 단계 표시를 되붙인다", () => {
    expect(stepsOf(firstPlan)).toEqual([{ tool: "write_post", purpose: "첫 글 쓰기", quote: "'[뮤즈] 첫 글' 비공개로" }]);
    expect(keepFlags(firstPlan, [{ tool: "write_post", status: "pending" }])[0]).toEqual({ tool: "write_post", status: "pending", show: true });
  });
});
