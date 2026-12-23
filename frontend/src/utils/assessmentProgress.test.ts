import { assessmentHasGrades } from "./assessmentProgress";

test("점수 자리만 있으면 아직 채점 전이다(#2615)", () => {
  expect(assessmentHasGrades({ byField: { q1: { max: 10 } }, final: { status: "draft" } })).toBe(false);
  expect(assessmentHasGrades({ byField: { q1: { score: 0 } } })).toBe(true);
  expect(assessmentHasGrades({ byField: { q1: { comment: "좋음" } } })).toBe(true);
  expect(assessmentHasGrades(undefined)).toBe(false);
});
