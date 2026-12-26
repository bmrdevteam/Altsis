import { FINAL_TEXT_STEP } from "../postProcess/steps.js";

test("앞 대화에서만 말한 해로 답의 요일을 맞춘다(2026-12-26 forms tf-recalc)", async () => {
  const input = { message: "강사 1명이 3회만 나와", history: [{ role: "user", content: "2027년 7월 14일 특강 기안 올려 줘" }] };
  const state = { result: { text: "카드에는 7월 14일(화)부터로 적혀 있습니다.", steps: [] } };
  const out = await FINAL_TEXT_STEP.run(state, { input, ctx: {}, now: new Date("2026-12-26T03:00:00Z"), turnFacts: {} });
  expect(JSON.stringify([out, state.text])).toContain("7월 14일(수)");
});
