import { draftTotals, firstOutOfRangeField, isScoreOutOfRange } from "./gradeScore";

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

test("고르는 중인 수준과 친 점수를 서버와 같은 셈으로 합산한다", () => {
  const rubrics = [
    { id: "r1", levels: [{ id: "a", points: 3 }, { id: "b", points: 1 }] },
    { id: "r2", levels: [{ id: "c", points: 2 }] },
  ];
  const form: any = {
    rubrics,
    fields: [
      field({ points: 1 }),
      field({ _id: "one", gradingMethod: "rubric", rubricId: "r1" }),
      field({ _id: "two", gradingMethod: "rubric", rubricIds: ["r1", "r2"] }),
      field({ _id: "none", gradingMethod: "none" }),
    ],
  };
  expect(draftTotals(form, { byField: {}, final: {} })).toEqual({ score: 0, max: 9 });
  const byField = { q1: { score: NaN }, one: { levelId: "b" }, two: { byRubric: { r1: { levelId: "a" }, r2: { levelId: "c" } } } };
  expect(draftTotals(form, { byField, final: {} })).toEqual({ score: 6, max: 9 });
  expect(draftTotals({ fields: [field({ gradingMethod: "none" })] } as any, { byField, final: {} })).toEqual({ score: 0, max: undefined });
});
