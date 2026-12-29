import { assessmentScoreError, ungradedFieldLabels } from "../../src/services/assessmentGrade.js";
import { applyAssessmentGradePatch, finalizeAssessment } from "../../src/services/altForms.js";

const form = { fields: [{ _id: "q1", label: "서술", gradingMethod: "manual_score", points: 10 }, { _id: "q2", label: "이름", type: "short" }], rubrics: [] };

test("만점을 넘는 점수는 거절하고, 비움(null)은 오류가 아니다(#2612)", () => {
  expect(assessmentScoreError(form, { q1: { score: 15 } }).message).toContain("0에서 10");
  expect(assessmentScoreError(form, { q1: { score: 7 } })).toBe("");
  expect(assessmentScoreError(form, { q1: { score: null } })).toBe("");
});

test("지운 점수는 비우고, 빈 항목이 있으면 확정하지 않는다(#2612)", () => {
  const graded = applyAssessmentGradePatch(form, {}, { byField: { q1: { score: 10 } } });
  expect(graded.byField.q1.score).toBe(10);
  const cleared = applyAssessmentGradePatch(form, graded, { byField: { q1: { score: null } } });
  expect(cleared.byField.q1.score).toBeUndefined();
  expect(ungradedFieldLabels(form, cleared)).toEqual(["서술"]);
  expect(finalizeAssessment(form, cleared).ok).toBe(false);
  expect(finalizeAssessment(form, graded).ok).toBe(true);
});
