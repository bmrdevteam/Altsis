/** 조건부 표시 연산자가 화면·모델·서버 계산에서 같은지(#2586: 모델에 before·after가 없어 저장이 막혔다). */
import fs from "fs";
import path from "path";
import { DISPLAY_CONDITION_OPERATORS } from "../../src/constants/displayCondition.js";
import { evaluateCondition } from "../../src/services/altForms.js";

test("화면 연산자 목록과 같다", () => {
  const src = fs.readFileSync(path.resolve("../frontend/src/types/altForm.ts"), "utf8");
  const block = src.slice(src.indexOf("export type TDisplayConditionOperator"), src.indexOf(";", src.indexOf("export type TDisplayConditionOperator")));
  const front = [...block.matchAll(/"([a-zA-Z]+)"/g)].map((m) => m[1]);
  expect([...front].sort()).toEqual([...DISPLAY_CONDITION_OPERATORS].sort());
});

test("서버 계산이 연산자마다 답한다", () => {
  const data = { d: "2026-03-01" };
  expect(evaluateCondition({ fieldId: "d", operator: "before", value: "2026-04-01" }, data)).toBe(true);
  expect(evaluateCondition({ fieldId: "d", operator: "after", value: "2026-04-01" }, data)).toBe(false);
  for (const operator of DISPLAY_CONDITION_OPERATORS) {
    expect(typeof evaluateCondition({ fieldId: "d", operator, value: "x" }, data)).toBe("boolean");
  }
});
