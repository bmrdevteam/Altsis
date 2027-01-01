import i18n from "i18n";
import { Dispatch, SetStateAction } from "react";
import style from "./altBoard.module.scss";
import { PanelButton } from "components/panel/Panel";
import { TAltForm, TAssessmentData } from "types/altForm";
import { TAltSheetRow } from "types/altSheet";
import { NO_PRINT_CLASS } from "utils/printArea";
import { TGradeDraft } from "./FieldAssessmentInline";
import AssessmentResultBanner from "./AssessmentResultBanner";
import { scoreOfKey } from "./pointsKeys";
import { draftTotals } from "./gradeScore";
import { gradeDraftDirty } from "./sheetUnsavedWork";

type Props = {
  form: TAltForm;
  row: TAltSheetRow;
  canManage: boolean;
  gradeDraft: TGradeDraft;
  setGradeDraft: Dispatch<SetStateAction<TGradeDraft>>;
  isSavingGrade: boolean;
  onSave: (opts?: { finalize?: boolean; unfinalize?: boolean }) => void;
};

/** 문서 보기 하단: 저장·확정과 총점·최종 코멘트 (항목 채점은 카드 인라인) */
const SheetAssessmentSection = ({
  form,
  row,
  canManage,
  gradeDraft,
  setGradeDraft,
  isSavingGrade,
  onSave,
}: Props) => {
  const assessment = (row.data?._assessment || {}) as TAssessmentData;
  const finalized = assessment.final?.status === "finalized";
  // 고치는 중이면 지금 고른 값으로 합산한다. 손대지 않았으면 저장된 총점 그대로다.
  const total = canManage && gradeDraftDirty(gradeDraft, assessment) ? draftTotals(form, gradeDraft) : assessment.final;

  if (!canManage) {
    if (finalized && row.data?._assessment) {
      return (
        <div className={style.docSection}>
          <div className={style.docSectionTitle}>{i18n.t("forms:grade.title")}</div>
          <AssessmentResultBanner form={form} assessment={assessment} />
        </div>
      );
    }
    return (
      <div className={style.docSection}>
        <div className={style.docSectionTitle}>{i18n.t("forms:grade.title")}</div>
        <div className={style.readonlyBanner}>
          <div className={style.readonlyBannerText}>
            <strong>{i18n.t("forms:grade.waiting")}</strong>
            <span>{i18n.t("forms:renderer.assess.pending")}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={style.docSection}>
      <div className={style.docSectionHeader}>
        <div className={style.docSectionTitle}>{i18n.t("forms:grade.titleGrade")}</div>
        <span
          className={`${style.approvalBadge} ${
            finalized ? style.badgeApproved : style.badgePending
          }`}
        >
          {finalized ? i18n.t("forms:grade.finalized") : i18n.t("forms:grade.draft")}
        </span>
        <div className={`${style.assessmentActions} ${style.noPrint} ${NO_PRINT_CLASS}`}>
          <PanelButton title={i18n.t("forms:grade.saveHint")} onClick={() => onSave()} disabled={isSavingGrade}>
            {i18n.t("forms:grade.save")}
          </PanelButton>
          {finalized ? (
            <PanelButton onClick={() => onSave({ unfinalize: true })} disabled={isSavingGrade}>
              {i18n.t("forms:grade.unfinalize")}
            </PanelButton>
          ) : (
            <PanelButton kind="primary" title={i18n.t("forms:grade.finalizeHint")} onClick={() => onSave({ finalize: true })} disabled={isSavingGrade}>
              {i18n.t("forms:grade.finalize")}
            </PanelButton>
          )}
        </div>
      </div>

      <div className={style.quizScoreBanner}>
        <div className={style.quizScoreText}>
          <strong>{i18n.t("forms:grade.total")}</strong>
          {total?.max != null ? (
            <div className={style.assessmentSummaryScore}>
              {i18n.t(scoreOfKey(total.max), { score: total.score ?? 0, max: total.max })}
            </div>
          ) : (
            <div className={style.assessmentSummaryMuted}>{i18n.t("forms:grade.noScore")}</div>
          )}
          {assessment.final?.comment && (
            <div className={style.assessmentSummaryComment}>
              {assessment.final.comment}
            </div>
          )}
        </div>
      </div>

      <div className={style.assessmentGradePanel}>
        <div className={style.assessmentFinalBlock}>
          <div className={style.assessmentFieldLabel}>{i18n.t("forms:grade.finalComment")}</div>
          <input
            className={style.filterInput}
            placeholder={i18n.t("forms:grade.finalCommentPlaceholder")}
            style={{ marginTop: 6, width: "100%" }}
            value={gradeDraft.final.comment || ""}
            onChange={(e) =>
              setGradeDraft((p) => ({
                ...p,
                final: {
                  ...p.final,
                  comment: e.target.value,
                },
              }))
            }
          />
        </div>
      </div>
    </div>
  );
};

export default SheetAssessmentSection;
