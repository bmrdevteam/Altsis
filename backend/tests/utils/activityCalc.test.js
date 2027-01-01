/** 활동의 자동 계산. 화면(frontend/src/utils/activityCalc.test.ts)과 같은 견본을 쓴다. */
import { recalculated, remapCalc, withCalculated } from "../../src/utils/activityCalc.js";

const { readFileSync } = require("fs");
const { join } = require("path");
const cases = JSON.parse(readFileSync(join(process.cwd(), "tests/fixtures/activityCalcCases.json"), "utf8"));

test.each(cases.map((one) => [one.name, one]))("%s", (_name, { fields, data, want }) => {
  const before = JSON.stringify(data);
  expect(withCalculated(fields, data)).toMatchObject(want);
  expect(JSON.stringify(data)).toBe(before);
});

test("복제한 활동의 셈은 새 문항을 가리킨다. 모르는 id는 그대로 둔다", () => {
  const ids = new Map([["a", "A"]]);
  expect(remapCalc({ min: 1, calc: { op: "minus", left: "a", right: "z" } }, ids)).toEqual({ min: 1, calc: { op: "minus", left: "A", right: "z" } });
  expect(remapCalc({ min: 1 }, ids)).toEqual({ min: 1 });
  expect(remapCalc(undefined, ids)).toBeUndefined();
});

test("다시 낼 때는 받은 칸과 셈하는 칸만 돌려준다. 저장된 결재선을 섞지 않는다", () => {
  const fields = [
    { _id: "t", type: "docResponse", validation: { table: {} } },
    { _id: "s", type: "number", validation: { calc: { op: "sum", field: "t", column: "금액" } } },
    { _id: "a", type: "approval" },
  ];
  const previous = { t: "| 금액 |\n| --- |\n| 5 |", s: "5", a: { steps: [] } };
  expect(recalculated(fields, previous, { title: "새 제목", s: "999" })).toEqual({ title: "새 제목", s: "5" });
});
