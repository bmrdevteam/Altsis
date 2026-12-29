import i18n from "i18n";
import style from "./altBoard.module.scss";
import { scoreCompactKey } from "./pointsKeys";
import {
  TAltForm,
  TAssessmentData,
  TAssessmentFieldGrade,
  TAssessmentFieldRubricGrade,
} from "types/altForm";

type Props = {
  form: TAltForm;
  assessment: TAssessmentData;
};

const labeledRubricEntries = (g: TAssessmentFieldGrade) =>
  Object.entries(g?.byRubric || {}).filter(
    ([, rg]: [string, TAssessmentFieldRubricGrade]) => !!rg?.levelLabel
  );

const AssessmentResultBanner = ({ form, assessment }: Props) => {
  const hasScore = assessment.final?.max != null;
  const fieldEntries = Object.entries(assessment.byField || {}).filter(
    ([, g]: [string, TAssessmentFieldGrade]) =>
      labeledRubricEntries(g).length > 0 ||
      !!g?.levelLabel ||
      !!g?.comment ||
      g?.score != null
  );

  return (
    <div className={`${style.quizScoreBanner} ${style.assessmentResultBanner}`}>
      <div className={style.assessmentResultHeader}>
        <div className={style.assessmentResultHeaderTop}>
          <span className={style.assessmentResultLabel}>{i18n.t("forms:grade.result")}</span>
          {hasScore && (
            <span className={style.assessmentResultTotal}>
              {assessment.final?.score ?? 0}
              <span className={style.assessmentResultTotalSep}>/</span>
              {assessment.final?.max}
              <span className={style.assessmentResultTotalUnit}>{i18n.t("forms:builder.quiz.pointsUnit")}</span>
            </span>
          )}
        </div>
        {assessment.final?.comment && (
          <p className={style.assessmentResultFinalComment}>
            {assessment.final.comment}
          </p>
        )}
      </div>

      {fieldEntries.length > 0 && (
        <ul className={style.assessmentResultList}>
          {fieldEntries.map(([fid, g]) => {
            const field = form.fields.find((f) => f._id === fid);
            const entries = labeledRubricEntries(g);
            return (
              <li key={fid} className={style.assessmentResultItem}>
                <div className={style.assessmentResultItemHead}>
                  <span className={style.assessmentResultItemTitle}>
                    {field?.label || i18n.t("forms:sheet.col.item")}
                  </span>
                  {g?.score != null && g?.max != null && (
                    <span className={style.assessmentResultItemScore}>
                      {i18n.t(scoreCompactKey(g.max), { score: g.score, max: g.max })}
                    </span>
                  )}
                </div>
                {(entries.length > 0 || g?.levelLabel) && (
                  <div className={style.assessmentResultLevelRow}>
                    {entries.map(([rid, rg]) => {
                      const rubric = form.rubrics?.find((r) => r.id === rid);
                      return (
                        <span key={rid} className={style.assessmentResultLevelChip}>
                          {rubric?.title ? `${rubric.title}: ` : ""}
                          {rg.levelLabel}
                          {rg.score != null ? i18n.t(rg.score === 1 ? "forms:misc.result.parenOne" : "forms:misc.result.parenMany", { n: rg.score }) : ""}
                        </span>
                      );
                    })}
                    {!entries.length && g?.levelLabel && (
                      <span className={style.assessmentResultLevelChip}>
                        {g.levelLabel}
                      </span>
                    )}
                  </div>
                )}
                {g?.comment && (
                  <p className={style.assessmentResultItemComment}>
                    {g.comment}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default AssessmentResultBanner;
