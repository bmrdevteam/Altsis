/** 활동의 자동 계산. 서버(backend/tests/utils/activityCalc.test.js)와 같은 견본을 쓴다. */
import cases from "./activityCalcCases.json";
import { withCalculated } from "./activityCalc";

it.each(cases.map((one) => [one.name, one] as const))("%s", (_name, { fields, data, want }) => {
  expect(withCalculated(fields as any[], data)).toMatchObject(want);
});
