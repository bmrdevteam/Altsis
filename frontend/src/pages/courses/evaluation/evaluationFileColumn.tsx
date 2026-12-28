import EvaluationFileCell from "./EvaluationFileCell";

type TColumn = { text: string; key: string; editable?: boolean };
type TEnrollment = { _id: string; evaluation?: Record<string, unknown> } | undefined;

/** 학생이 보는 평가 표(tableV2)의 파일 열 */
export const evaluationFileColumn = (
  { text, key, editable }: TColumn,
  enrollment: TEnrollment,
  save: (evaluation: Record<string, unknown>) => Promise<unknown>,
) => ({
  text,
  key,
  type: "text" as const,
  minWidth: "200px",
  render: () =>
    enrollment && (
      <EvaluationFileCell
        enrollmentId={enrollment._id}
        label={text}
        value={enrollment.evaluation?.[text]}
        onSave={editable ? (items) => save({ [text]: items }) : undefined}
      />
    ),
});
