import type { FormEvent } from "react";
import type { TAltForm, TAltFormField } from "types/altForm";
import type { TGradeDraft } from "./FieldAssessmentInline";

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
