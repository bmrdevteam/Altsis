import { sentence } from "../messages/sentences.js";
/**
 * 평가 채점 입력 검사(#2612). services/altForms.js의 채점 패치·확정이 같이 쓴다.
 * - 만점보다 크거나 0보다 작은 점수는 말없이 맞추지 않고 거절한다.
 * - 사람이 채점할 항목(점수·루브릭·이수)에 값이 없으면 확정하지 않는다: 빈 점수가 0점으로 확정됐다.
 */
const MANUAL = new Set(["manual_score", "rubric", "completion"]);
const fieldIdOf = (f) => String(f?._id ?? f?.id ?? "");

/** 채점 패치의 점수 오류(응답 본문 `{ message, code, params }`). 없으면 "". null은 「비움」이라 오류가 아니다. */
export const assessmentScoreError = (form, byField) => {
  for (const [fid, update] of Object.entries(byField || {})) {
    if (update?.score === undefined || update?.score === null || update?.score === "") continue;
    const field = (form?.fields || []).find((f) => fieldIdOf(f) === fid);
    if (!field || !MANUAL.has(field.gradingMethod) || field.gradingMethod === "rubric") continue;
    const s = Number(update.score);
    const max = Number(field.points) || 0;
    if (!Number.isFinite(s) || s < 0 || s > max) return field.label ? sentence("scoreOutOfRange", { label: field.label, max }) : sentence("scoreOutOfRangeUnnamed", { max });
  }
  return "";
};

/** 사람이 채점할 항목 중 값이 없는 것의 이름. */
export const ungradedFieldLabels = (form, assessment) =>
  (form?.fields || [])
    .filter((f) => MANUAL.has(f.gradingMethod))
    .filter((f) => {
      const g = assessment?.byField?.[fieldIdOf(f)];
      return !g || (g.score === undefined || g.score === null) && !g.levelId;
    })
    .map((f) => f.label || "항목");

export const ungradedMessage = (labels) => `채점하지 않은 항목이 ${labels.length}개 있어 확정하지 않았습니다: ${labels.slice(0, 5).join(", ")}`;
