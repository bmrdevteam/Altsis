import { useMemo, useRef, useState } from "react";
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
  const { AltSheetRowAPI, AltFormAPI, BoardAPI } = useAPIv2();
  const [draft, setDraft] = useState<TLineEditDraftStep[] | null>(null);
  const [candidates, setCandidates] = useState<TApprovalApprover[]>([]);
  const [busy, setBusy] = useState(false);
  const addedCount = useRef(0);
  const currentApprover = approvalData.steps[approvalData.currentStep]?.approver;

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
          data: { [field._id]: { lineEdit: { steps: lineEditPayload(draft) } } },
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
          다음 결재라인 수정
        </Button>
      </div>
    );
  }

  const position = approvalData.currentStep + 2;
  return (
    <div className={`${style.approvalLineEditor} ${NO_PRINT_CLASS}`}>
      <p className={style.approvalCancelHint}>
        내 다음 단계만 바꿀 수 있습니다. 양식에서 정한 승인자는 뺄 수 없습니다.
      </p>
      {draft.length === 0 ? (
        <p className={style.approvalLineEditorEmpty}>
          다음 단계가 없습니다. 지금 승인하면 결재가 끝납니다.
        </p>
      ) : (
        <ol className={style.approvalLineEditorList}>
          {draft.map((step, i) => (
            <li key={step.key} className={style.approvalLineEditorItem}>
              <span className={style.approvalLineEditorOrder}>
                {position + i}단계
              </span>
              <span className={style.approvalLineEditorName}>
                {formatApproverLabel(step.approver)}
                {step.fixed && (
                  <span className={style.approvalLineEditorFixed}>고정</span>
                )}
              </span>
              <button
                type="button"
                className={style.approvalLineEditorBtn}
                aria-label={`${position + i}단계 위로`}
                disabled={busy || !canMoveDraftStep(draft, i, -1)}
                onClick={() => setDraft(moveDraftStep(draft, i, -1))}
              >
                ↑
              </button>
              <button
                type="button"
                className={style.approvalLineEditorBtn}
                aria-label={`${position + i}단계 아래로`}
                disabled={busy || !canMoveDraftStep(draft, i, 1)}
                onClick={() => setDraft(moveDraftStep(draft, i, 1))}
              >
                ↓
              </button>
              <button
                type="button"
                className={style.approvalLineEditorBtn}
                aria-label={`${step.approver?.userName || ""} 빼기`}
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
        placeholder="추가할 승인자 이름 또는 아이디"
        ariaLabel="추가할 승인자 검색"
        onPick={(user) => {
          addedCount.current += 1;
          setDraft(addDraftStep(draft, user, `added-${addedCount.current}`));
        }}
      />
      <div className={style.docSectionActions}>
        <Button type="ghost" onClick={() => setDraft(null)} disabled={busy}>
          취소
        </Button>
        <Button onClick={save} disabled={busy}>
          결재라인 저장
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
              {new Date(entry.editedAt).toLocaleString("ko-KR", {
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
