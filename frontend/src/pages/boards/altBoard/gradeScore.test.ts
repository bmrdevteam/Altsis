import { firstOutOfRangeField, isScoreOutOfRange } from "./gradeScore";

const field = (over = {}): any => ({
  _id: "q1",
  gradingMethod: "manual_score",
  points: 10,
  ...over,
});

test("0부터 만점까지만 받는다(#2612)", () => {
  for (const ok of [undefined, null, 0, 7.5, 10])
    expect(isScoreOutOfRange(field(), ok)).toBe(false);
  for (const bad of [-1, 10.5, 15, NaN])
    expect(isScoreOutOfRange(field(), bad)).toBe(true);
  expect(isScoreOutOfRange(field({ points: undefined }), 1)).toBe(true);
});

test("점수를 치지 않는 채점 방식은 보지 않는다", () => {
  expect(isScoreOutOfRange(field({ gradingMethod: "rubric" }), 15)).toBe(false);
  expect(isScoreOutOfRange(field({ gradingMethod: "completion" }), 15)).toBe(
    true,
  );
});

test("저장을 막을 첫 항목을 찾는다", () => {
  const form: any = {
    fields: [field(), field({ _id: "q2" }), field({ _id: "q3" })],
  };
  const draft = {
    byField: { q1: { score: 3 }, q2: { score: 15 }, q3: { score: -1 } },
    final: {},
  };
  expect(firstOutOfRangeField(form, draft)?._id).toBe("q2");
  expect(
    firstOutOfRangeField(form, { byField: {}, final: {} }),
  ).toBeUndefined();
});
