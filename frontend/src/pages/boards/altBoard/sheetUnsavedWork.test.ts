import { gradeDraftDirty, gradeDraftFromAssessment, gradePatchFromDraft } from "./sheetUnsavedWork";

const saved = { byField: { q1: { score: 10, comment: "좋음" } }, final: { comment: "" } };

test("저장한 채점과 다르면 저장하지 않은 것으로 본다(#2612)", () => {
  const draft = gradeDraftFromAssessment(saved);
  expect(gradeDraftDirty(draft, saved)).toBe(false);
  expect(gradeDraftDirty({ ...draft, byField: { q1: { ...draft.byField.q1, score: 7 } } }, saved)).toBe(true);
  expect(gradeDraftDirty({ byField: {}, final: {} }, undefined)).toBe(false);
});

test("지운 점수는 null로 보낸다(#2612)", () => {
  const draft = { byField: { q1: { score: undefined, comment: "좋음" } }, final: {} };
  expect(gradePatchFromDraft(draft, saved).byField.q1.score).toBeNull();
});
