import i18n from "i18n";
import style from "./altBoard.module.scss";
import { TAltForm, TAltFormField } from "types/altForm";
import { TAssessmentGradeChatPayload } from "types/aiChat";
type GradeEntry = NonNullable<TAssessmentGradeChatPayload["byField"]>[string];

type Props = {
  form: TAltForm;
  payload: TAssessmentGradeChatPayload;
};

const GradeFieldBlock = ({ field, form, grade }: { field: TAltFormField; form: TAltForm; grade: GradeEntry }) => (
  <div className={style.aiChatGradeField}>
    <div className={style.assessmentFieldLabel}>{field.label?.trim() || i18n.t("forms:sheet.col.item")}</div>
    {Object.entries(grade.byRubric || {}).map(([id, { comment }]) => (
      <div key={id} className={style.assessmentRubricBlock}>
        <div className={style.assessmentRubricTitle}>
          {(form.rubrics || []).find((rubric) => rubric.id === id)?.title || i18n.t("forms:builder.assess.rubric")}
        </div>
        <p className={style.aiChatGradeComment}>{comment}</p>
      </div>
    ))}
    {grade.comment ? <p className={style.aiChatGradeComment}>{grade.comment}</p> : null}
  </div>
);

/** 학생이 챗봇에서 받은 피드백. 서버가 의견만 보낸다(수준과 점수는 선생님이 정한다). */
const FormAiChatGradeResult = ({ form, payload }: Props) => {
  const byField = payload.byField || {};
  const blocks = (form.fields || [])
    .filter(
      (field) =>
        field.gradingMethod &&
        field.gradingMethod !== "none" &&
        field.permission !== "owner"
    )
    .flatMap((field) => {
      const grade = byField[field._id] || byField[String(field._id)];
      return grade ? [{ field, grade }] : [];
    });
  const finalComment = payload.final?.comment?.trim();
  if (!blocks.length && !finalComment) return null;

  return (
    <div className={style.aiChatGradeResult}>
      {blocks.map(({ field, grade }) => (
        <GradeFieldBlock
          key={field._id}
          field={field}
          form={form}
          grade={grade}
        />
      ))}
      {finalComment ? (
        <div className={style.aiChatGradeField}>
          <div className={style.assessmentFieldLabel}>{i18n.t("forms:misc.result.overall")}</div>
          <p className={style.aiChatGradeComment}>{finalComment}</p>
        </div>
      ) : null}
    </div>
  );
};

export default FormAiChatGradeResult;
