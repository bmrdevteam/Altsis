import { useEffect, useMemo, useRef, useState } from "react";
import { intlLocale } from "i18n/format";
import { useTranslation } from "react-i18next";
import style from "./altBoard.module.scss";
import Button from "components/button/Button";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TAltFormField } from "types/altForm";
import { TAltSheetRow } from "types/altSheet";
import {
  formatApproverLabel,
  TApprovalApprover,
  TApprovalValueV2,
} from "utils/approvalLine";
import {
  addDraftStep,
  canMoveDraftStep,
  isDraftChanged,
  laterStepsDraft,
  lineEditPayload,
  lineEditSummary,
  moveDraftStep,
  readLineEdits,
  removeDraftStep,
  TLineEditDraftStep,
} from "utils/approvalLineEdit";
import { NO_PRINT_CLASS } from "utils/printArea";
import {
  approvalCandidatesForForm,
  ApprovalUserSearchInput,
} from "./ApprovalCirculationPicker";

type Props = {
  field: TAltFormField;
  row: TAltSheetRow;
  approvalData: TApprovalValueV2;
  disabled?: boolean;
  onSaved: (row: TAltSheetRow) => void;
};

/** 지금 차례인 승인자가 자기 다음 결재 단계를 더하거나 빼는 칸 */
const ApprovalLineEditor = ({
  field,
  row,
  approvalData,
  disabled = false,
  onSaved,
}: Props) => {
  const { t } = useTranslation("forms");
  const { AltSheetRowAPI, AltFormAPI, BoardAPI } = useAPIv2();
  const [draft, setDraft] = useState<TLineEditDraftStep[] | null>(null);
  const [candidates, setCandidates] = useState<TApprovalApprover[]>([]);
  const [busy, setBusy] = useState(false);
  const addedCount = useRef(0);
  const currentApprover = approvalData.steps[approvalData.currentStep]?.approver;
  // 고치기 칸을 연 단계. 그 뒤 승인·취소로 단계가 바뀌면 칸을 닫는다(#2663: 낡은 칸으로 저장해 2차 승인자가 빠짐). 서버도 fromStep으로 거른다.
  const draftStep = useRef<number | null>(null);
  useEffect(() => {
    if (draftStep.current !== null && draftStep.current !== approvalData.currentStep) setDraft(null);
  }, [approvalData.currentStep]);

  const takenIds = useMemo(() => {
    const ids = new Set<string>();
    if (currentApprover?.userId) ids.add(currentApprover.userId);
    for (const step of draft || []) {
      if (step.approver?.userId) ids.add(step.approver.userId);
    }
    return ids;
  }, [draft, currentApprover?.userId]);

  const startEdit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const [{ board }, { form }] = await Promise.all([
        BoardAPI.RBoard({ params: { _id: row.board } }),
        AltFormAPI.RAltForm({ params: { _id: row.form } }),
      ]);
      setCandidates(
        approvalCandidatesForForm(form, board, board.circulationCandidates ?? [])
      );
      draftStep.current = approvalData.currentStep;
      setDraft(laterStepsDraft(approvalData));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!draft || busy) return;
    if (!isDraftChanged(approvalData, draft)) {
      setDraft(null);
      return;
    }
    setBusy(true);
    try {
      const { row: updated } = await AltSheetRowAPI.UAltSheetRow({
        params: { _id: row._id },
        data: {
          data: { [field._id]: { lineEdit: { steps: lineEditPayload(draft), fromStep: draftStep.current } } },
        },
      });
      setDraft(null);
      onSaved(updated);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  if (!draft) {
    return (
      <div className={style.docSectionActions}>
        <Button
          type="ghost"
          onClick={startEdit}
          disabled={disabled || busy}
        >
          {t("approvalView.editor.title")}
        </Button>
      </div>
    );
  }

  const position = approvalData.currentStep + 2;
  return (
    <div className={`${style.approvalLineEditor} ${NO_PRINT_CLASS}`}>
      <p className={style.approvalCancelHint}>
        {t("approvalView.editor.hint")}
      </p>
      {draft.length === 0 ? (
        <p className={style.approvalLineEditorEmpty}>
          {t("approvalView.editor.none")}
        </p>
      ) : (
        <ol className={style.approvalLineEditorList}>
          {draft.map((step, i) => (
            <li key={step.key} className={style.approvalLineEditorItem}>
              <span className={style.approvalLineEditorOrder}>
                {t("approvalView.editor.step", { n: position + i })}
              </span>
              <span className={style.approvalLineEditorName}>
                {formatApproverLabel(step.approver)}
                {step.fixed && (
                  <span className={style.approvalLineEditorFixed}>{t("approvalView.editor.fixed")}</span>
                )}
              </span>
              <button
                type="button"
                className={style.approvalLineEditorBtn}
                aria-label={t("approvalView.editor.upAria", { n: position + i })}
                disabled={busy || !canMoveDraftStep(draft, i, -1)}
                onClick={() => setDraft(moveDraftStep(draft, i, -1))}
              >
                ↑
              </button>
              <button
                type="button"
                className={style.approvalLineEditorBtn}
                aria-label={t("approvalView.editor.downAria", { n: position + i })}
                disabled={busy || !canMoveDraftStep(draft, i, 1)}
                onClick={() => setDraft(moveDraftStep(draft, i, 1))}
              >
                ↓
              </button>
              <button
                type="button"
                className={style.approvalLineEditorBtn}
                aria-label={t("approvalView.editor.removeAria", { name: step.approver?.userName || "" })}
                disabled={busy || step.fixed}
                onClick={() => setDraft(removeDraftStep(draft, i))}
              >
                ×
              </button>
            </li>
          ))}
        </ol>
      )}
      <ApprovalUserSearchInput
        candidates={candidates}
        excludeIds={takenIds}
        disabled={busy}
        placeholder={t("approvalView.editor.addPlaceholder")}
        ariaLabel={t("approvalView.editor.addAria")}
        onPick={(user) => {
          addedCount.current += 1;
          setDraft(addDraftStep(draft, user, `added-${addedCount.current}`));
        }}
      />
      <div className={style.docSectionActions}>
        <Button type="ghost" onClick={() => setDraft(null)} disabled={busy}>
          {t("approvalView.editor.cancel")}
        </Button>
        <Button onClick={save} disabled={busy}>
          {t("approvalView.editor.save")}
        </Button>
      </div>
    </div>
  );
};

/** 결재라인을 누가 어떻게 바꿨는지 보여준다. */
export const ApprovalLineEditHistory = ({ value }: { value: unknown }) => {
  const entries = readLineEdits(value);
  if (entries.length === 0) return null;
  return (
    <ul className={style.approvalLineEditHistory}>
      {entries.map((entry, i) => (
        <li key={`${entry.editedAt || ""}-${i}`}>
          {lineEditSummary(entry)}
          {entry.editedAt && (
            <span className={style.approvalLineEditHistoryTime}>
              {new Date(entry.editedAt).toLocaleString(intlLocale(), {
                month: "numeric",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
};

export default ApprovalLineEditor;
