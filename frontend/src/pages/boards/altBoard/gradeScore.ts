import type { FormEvent } from "react";
import type { TAltForm, TAltFormField } from "types/altForm";
import type { TGradeDraft } from "./FieldAssessmentInline";
import { getFieldRubrics, selectedLevelsFromDraft } from "./FieldRubricPanel";

/**
 * 사람이 치는 채점 점수의 규칙(#2612). 서버 services/assessmentGrade.js와 같다: 0부터 만점까지.
 * 친 값은 고치거나 버리지 않고 초안에 그대로 두고, 벗어나면 그 칸에서 알리고 저장을 막는다.
 * 가산점처럼 만점을 넘길 수 있는 설정은 없다.
 */
export const maxScoreOf = (field: Pick<TAltFormField, "points">) =>
  Number(field.points) || 0;

/** 점수 칸에 친 것. 빈 칸은 undefined, 숫자가 덜 된 글(「1e」)은 NaN(지운 점수로 저장되지 않게). */
export const typedScore = (
  e: FormEvent<HTMLInputElement>,
): number | undefined => {
  const input = e.currentTarget;
  if (input.validity?.badInput) return NaN;
  return input.value === "" ? undefined : Number(input.value);
};

export const isScoreOutOfRange = (
  field: TAltFormField,
  score: number | null | undefined,
) => {
  if (
    field.gradingMethod !== "manual_score" &&
    field.gradingMethod !== "completion"
  )
    return false;
  if (score === undefined || score === null) return false;
  return !(score >= 0 && score <= maxScoreOf(field)); // NaN도 걸린다
};

/** 저장하면 안 되는 점수가 든 첫 항목. */
export const firstOutOfRangeField = (form: TAltForm, draft: TGradeDraft) =>
  form.fields.find((field) =>
    isScoreOutOfRange(field, draft.byField[field._id]?.score),
  );

export const scoreInputId = (fieldId: string) => `grade-score-${fieldId}`;

/** 저장하기 전의 총점. 서버 recomputeAssessmentTotals(services/altForms.js)와 같은 셈: 루브릭은 고른 수준의 점수, 나머지는 친 점수. */
export const draftTotals = (form: TAltForm, draft: TGradeDraft): { score: number; max?: number } => {
  let score = 0;
  let max: number | undefined;
  for (const field of form.fields) {
    const method = field.gradingMethod;
    if (!method || method === "none") continue;
    const grade = draft.byField[field._id];
    if (method === "rubric") {
      const rubrics = getFieldRubrics(field, form.rubrics);
      const picked = selectedLevelsFromDraft(grade, rubrics);
      for (const { id, levels } of rubrics) {
        max = (max ?? 0) + Math.max(0, ...(levels || []).map((level) => Number(level.points) || 0));
        score += Number(levels?.find((level) => level.id === picked[id])?.points) || 0;
      }
    } else {
      max = (max ?? 0) + maxScoreOf(field);
      score += Number(grade?.score) || 0;
    }
  }
  return { score, max };
};
