import { reportBudgetNote, saidBudget } from "../reportBudget.js";

test("사용자가 말한 예산을 읽는다", () => {
  expect(saidBudget("예산은 700,000원이고 목표는 600,000원 이하야")).toBe(700000);
  expect(saidBudget("예산 70만 원 안에서")).toBe(700000);
  expect(saidBudget("예산이 60만원으로 바뀌었어. 예산 항목은 비품비")).toBe(600000);
  expect(saidBudget("예산 전용 요청 기안 써 줘. 한 대 389,000원")).toBe(0);
});

test("결과 보고서를 쓰는 턴에만 집행률과 잔액을 적으라고 한다", () => {
  const said = "커버글라스 구입 품의서 써 줘. 예산 700,000원, 목표 600,000원 이하";
  expect(reportBudgetNote({ message: "실제로는 510,000원 썼어. 결과 보고서 써 줘", said })).toContain("집행액 ÷ 700,000원");
  expect(reportBudgetNote({ message: "한 장으로 줄여 줘", said })).toBe("");
  expect(reportBudgetNote({ message: "결과 보고서 써 줘", said: "회의록 써 줘" })).toBe("");
});
