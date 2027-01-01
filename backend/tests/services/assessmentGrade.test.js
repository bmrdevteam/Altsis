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

test("루브릭이 여럿이면 모두 매겨야 확정한다", () => {
  const levels = [{ id: "a", label: "잘함", points: 3 }];
  const rubricForm = {
    fields: [{ _id: "q1", label: "과제물", gradingMethod: "rubric", rubricIds: ["r1", "r2", "gone"] }],
    rubrics: [{ id: "r1", title: "내용", levels }, { id: "r2", title: "근거", levels }],
  };
  const one = applyAssessmentGradePatch(rubricForm, {}, { byField: { q1: { byRubric: { r1: { levelId: "a" } } } } });
  expect(ungradedFieldLabels(rubricForm, one)).toEqual(["과제물"]);
  expect(finalizeAssessment(rubricForm, one).ok).toBe(false);
  const both = applyAssessmentGradePatch(rubricForm, one, { byField: { q1: { byRubric: { r2: { levelId: "a" } } } } });
  expect(finalizeAssessment(rubricForm, both).ok).toBe(true); // 지워진 루브릭(gone)은 막지 않는다
});

test("예전 채점(levelId 하나)은 루브릭이 하나일 때 그대로 확정된다", () => {
  const rubricForm = {
    fields: [{ _id: "q1", label: "과제물", gradingMethod: "rubric", rubricIds: ["r1"] }],
    rubrics: [{ id: "r1", title: "내용", levels: [{ id: "a", label: "잘함", points: 3 }] }],
  };
  expect(finalizeAssessment(rubricForm, { byField: { q1: { levelId: "a", score: 3 } } }).ok).toBe(true);
});
