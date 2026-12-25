import i18n from "i18n";
import { Dispatch, FormEvent, SetStateAction, useMemo, useState } from "react";
import style from "./altBoard.module.scss";
import { isScoreOutOfRange, maxScoreOf, scoreInputId, typedScore } from "./gradeScore";
import { outOfKey, scoreCompactKey, scoreOfKey } from "./pointsKeys";
import {
  TAltForm,
  TAltFormField,
  TAssessmentData,
  TAssessmentFieldGrade,
} from "types/altForm";
import { NO_PRINT_CLASS } from "utils/printArea";
import FieldRubricPanel, {
  getFieldRubrics,
  selectedLevelsFromDraft,
} from "./FieldRubricPanel";

export type TGradeDraft = {
  byField: Record<
    string,
    {
      score?: number;
      levelId?: string;
      comment?: string;
      byRubric?: Record<string, { levelId?: string; comment?: string }>;
    }
  >;
  final: { comment?: string };
};

type Props = {
  field: TAltFormField;
  form: TAltForm;
  canManage: boolean;
  /** 문서 수정 중이면 채점 컨트롤 숨김 */
  isEditingDoc?: boolean;
  gradeDraft: TGradeDraft;
  setGradeDraft: Dispatch<SetStateAction<TGradeDraft>>;
  assessment: TAssessmentData;
};

const methodBadgeLabel = (method: string, rubricCount: number): string => {
  if (method === "completion") return i18n.t("forms:grade.method.completion");
  if (method === "manual_score") return i18n.t("forms:grade.method.manual");
  if (rubricCount > 1) return i18n.t("forms:grade.method.rubrics", { n: rubricCount });
  return i18n.t("forms:grade.method.rubric");
};

const FieldAssessmentInline = ({
  field,
  form,
  canManage,
  isEditingDoc,
  gradeDraft,
  setGradeDraft,
  assessment,
}: Props) => {
  const method = field.gradingMethod;
  const rubrics = useMemo(
    () => getFieldRubrics(field, form.rubrics),
    [field, form.rubrics]
  );
  const finalized = assessment.final?.status === "finalized";
  const savedGrade = (assessment.byField || {})[field._id] as
    | TAssessmentFieldGrade
    | undefined;
  const draft = gradeDraft.byField[field._id] || {};

  const selectedByRubric = useMemo(() => {
    if (canManage) return selectedLevelsFromDraft(draft, rubrics);
    const out: Record<string, string | undefined> = {};
    const by = savedGrade?.byRubric || {};
    for (const rubric of rubrics) {
      const lid = by[rubric.id]?.levelId || savedGrade?.levelId;
      if (lid) out[rubric.id] = lid;
    }
    return out;
  }, [canManage, draft, rubrics, savedGrade]);

  const summaryText = useMemo(() => {
    if (!method || method === "none") return "";
    if (canManage) {
      const parts: string[] = [];
      if (method === "rubric") {
        const labels = rubrics
          .map((r) => {
            const id = selectedByRubric[r.id];
            const level = (r.levels || []).find((l) => l.id === id);
            return level
              ? level.points != null ? i18n.t(level.points === 1 ? "forms:grade.levelPointsOne" : "forms:grade.levelPointsMany", { label: level.label, points: level.points }) : level.label
              : "";
          })
          .filter(Boolean);
        parts.push(labels.length ? labels.join(", ") : i18n.t("forms:grade.noLevel"));
      } else if (draft.score != null && !Number.isNaN(draft.score)) {
        parts.push(i18n.t(scoreOfKey(field.points), { score: draft.score, max: field.points || 0 }));
      } else {
        parts.push(i18n.t("forms:grade.noScoreInput"));
      }
      if (draft.comment?.trim()) parts.push(i18n.t("forms:grade.hasComment"));
      return parts.join(" · ");
    }
    if (finalized) {
      const parts: string[] = [];
      if (savedGrade?.score != null && savedGrade?.max != null) {
        parts.push(i18n.t(scoreCompactKey(savedGrade.max), { score: savedGrade.score, max: savedGrade.max }));
      }
      if (savedGrade?.levelLabel) parts.push(savedGrade.levelLabel);
      if (savedGrade?.comment?.trim()) parts.push(i18n.t("forms:grade.hasComment"));
      return parts.length ? parts.join(" · ") : i18n.t("forms:grade.result");
    }
    return method === "rubric" ? i18n.t("forms:grade.viewCriteria") : i18n.t("forms:grade.guide");
  }, [
    canManage,
    method,
    rubrics,
    selectedByRubric,
    draft.score,
    draft.comment,
    field.points,
    finalized,
    savedGrade,
  ]);

  const [open, setOpen] = useState(() => canManage);

  if (!method || method === "none") return null;
  if (isEditingDoc) return null;

  const scoreInvalid = canManage && isScoreOutOfRange(field, draft.score);
  const scoreErrorId = `${scoreInputId(field._id)}-error`;
  const gradeOpen = open || scoreInvalid; // 저장을 막는 칸은 접히지 않는다
  const changeScore = (e: FormEvent<HTMLInputElement>) => {
    const score = typedScore(e);
    setGradeDraft((p) => ({
      ...p,
      byField: { ...p.byField, [field._id]: { ...p.byField[field._id], score } },
    }));
  };

  const title = canManage ? i18n.t("forms:grade.titleGrade") : i18n.t("forms:grade.title");

  // 응답자
  if (!canManage) {
    const hasBody =
      (method === "rubric" && rubrics.length > 0) || finalized;
    if (!hasBody) return null;

    return (
      <div
        className={`${style.assessmentFieldGrade} ${style.noPrint} ${NO_PRINT_CLASS}`}
      >
        <button
          type="button"
          className={style.assessmentFieldGradeToggle}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <span className={style.assessmentFieldGradeToggleMain}>
            <span className={style.assessmentFieldGradeToggleTitle}>
              {title}
            </span>
            <span className={style.assessmentFieldGradeToggleSummary}>
              {summaryText}
            </span>
          </span>
          <span className={style.rubricPanelToggleIcon} aria-hidden>
            {open ? "▾" : "▸"}
          </span>
        </button>
        {open && (
          <div className={style.assessmentFieldGradeBody}>
            {method === "rubric" && rubrics.length > 0 && (
              <FieldRubricPanel
                rubrics={rubrics}
                mode="criteria"
                selectedByRubric={finalized ? selectedByRubric : {}}
                toggleLabel={i18n.t("forms:grade.criteriaDetail")}
                defaultOpen={finalized}
              />
            )}
            {finalized && (
              <div className={style.assessmentInlineResult}>
                {savedGrade?.score != null && savedGrade?.max != null && (
                  <div className={style.assessmentInlineResultScore}>
                    {i18n.t(scoreOfKey(savedGrade.max), { score: savedGrade.score, max: savedGrade.max })}
                  </div>
                )}
                {savedGrade?.levelLabel &&
                  !Object.keys(savedGrade.byRubric || {}).length && (
                    <div>{savedGrade.levelLabel}</div>
                  )}
                {savedGrade?.comment && (
                  <div className={style.assessmentInlineResultComment}>
                    <span className={style.assessmentCommentLabel}>{i18n.t("forms:grade.comment")}</span>
                    {savedGrade.comment}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // 관리자 채점
  return (
    <div
      className={`${style.assessmentFieldGrade} ${style.noPrint} ${NO_PRINT_CLASS}`}
    >
      <button
        type="button"
        className={style.assessmentFieldGradeToggle}
        aria-expanded={gradeOpen}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={style.assessmentFieldGradeToggleMain}>
          <span className={style.assessmentFieldGradeToggleTitle}>
            {title}
            <span className={style.assessmentMethodBadge}>
              {methodBadgeLabel(method, rubrics.length)}
            </span>
          </span>
          <span className={style.assessmentFieldGradeToggleSummary}>
            {summaryText}
          </span>
        </span>
        <span className={style.rubricPanelToggleIcon} aria-hidden>
          {gradeOpen ? "▾" : "▸"}
        </span>
      </button>

      {gradeOpen && (
        <div className={style.assessmentFieldGradeBody}>
          {(method === "manual_score" || method === "completion") && (
            <div className={style.assessmentScoreRow}>
              <span className={style.assessmentCommentLabel}>{i18n.t("forms:grade.score")}</span>
              <input
                id={scoreInputId(field._id)}
                className={style.filterInput}
                type="number"
                min={0}
                max={maxScoreOf(field)}
                step="any"
                style={{ width: 80 }}
                aria-label={i18n.t("forms:grade.score")}
                aria-invalid={scoreInvalid}
                aria-describedby={scoreInvalid ? scoreErrorId : undefined}
                value={draft.score === undefined || Number.isNaN(draft.score) ? "" : draft.score}
                onChange={changeScore}
                onInput={changeScore} // 「1e」를 지우면 value가 ""에서 ""라 onChange가 오지 않는다
              />
              <span>{i18n.t(outOfKey(field.points), { max: field.points || 0 })}</span>
            </div>
          )}
          {scoreInvalid && (
            <div id={scoreErrorId} role="alert" className={style.questionError}>
              {i18n.t("forms:grade.scoreRange", { max: maxScoreOf(field) })}
            </div>
          )}

          {method === "rubric" &&
            (rubrics.length === 0 ? (
              <div className={style.assessmentHint}>
                {i18n.t("forms:grade.noRubric")}
              </div>
            ) : (
              <FieldRubricPanel
                rubrics={rubrics}
                mode="grade"
                selectedByRubric={selectedByRubric}
                onSelectLevel={(rubricId, levelId) => {
                  setGradeDraft((p) => {
                    const prev = p.byField[field._id] || {};
                    return {
                      ...p,
                      byField: {
                        ...p.byField,
                        [field._id]: {
                          ...prev,
                          byRubric: {
                            ...(prev.byRubric || {}),
                            [rubricId]: {
                              ...(prev.byRubric?.[rubricId] || {}),
                              levelId,
                            },
                          },
                          levelId:
                            rubrics.length === 1 ? levelId : prev.levelId,
                        },
                      },
                    };
                  });
                }}
                toggleLabel={i18n.t("forms:grade.allCriteria")}
              />
            ))}

          <div className={style.assessmentCommentBlock}>
            <label
              className={style.assessmentCommentLabel}
              htmlFor={`grade-comment-${field._id}`}
            >
              {i18n.t("forms:grade.comment")}
              <span className={style.assessmentCommentOptional}>{i18n.t("forms:grade.optional")}</span>
            </label>
            <textarea
              id={`grade-comment-${field._id}`}
              className={style.assessmentCommentInput}
              placeholder={i18n.t("forms:grade.commentPlaceholder")}
              rows={2}
              value={draft.comment || ""}
              onChange={(e) =>
                setGradeDraft((p) => ({
                  ...p,
                  byField: {
                    ...p.byField,
                    [field._id]: {
                      ...draft,
                      comment: e.target.value,
                    },
                  },
                }))
              }
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default FieldAssessmentInline;
