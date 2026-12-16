import { useEffect, useState } from "react";
import style from "./altBoard.module.scss";
import Button from "components/button/Button";
import { TAltFormField } from "types/altForm";
import { TAltSheetRow } from "types/altSheet";
import {
  canCancelLastApproval,
  isCurrentApprover,
  normalizeApprovalValue,
  TApprovalValueV2,
} from "utils/approvalLine";
import { NO_PRINT_CLASS } from "utils/printArea";
import ApprovalProgressBlock from "./ApprovalProgressBlock";
import ApprovalLineEditor, { ApprovalLineEditHistory } from "./ApprovalLineEditor";

type Props = {
  field: TAltFormField;
  row: TAltSheetRow;
  currentUserId?: string;
  reason: string;
  onReasonChange: (value: string) => void;
  onApprove: () => void;
  onReject: () => void;
  onCancel?: () => void;
  actionsDisabled?: boolean;
  /** 지금 차례 승인자가 다음 결재라인을 저장한 뒤 목록에 반영할 때 */
  onRowUpdated?: (row: TAltSheetRow) => void;
};

const overallLabel = (status: TApprovalValueV2["overallStatus"]) => {
  if (status === "approved") return "최종 승인";
  if (status === "rejected") return "반려";
  return "결재 진행 중";
};

const SheetApprovalDocSection = ({
  field,
  row,
  currentUserId,
  reason,
  onReasonChange,
  onApprove,
  onReject,
  onCancel,
  actionsDisabled = false,
  onRowUpdated,
}: Props) => {
  // 결재라인을 저장하면 부모가 새 행을 주기 전까지 저장된 값을 보여준다
  const [savedRow, setSavedRow] = useState<TAltSheetRow | null>(null);
  useEffect(() => setSavedRow(null), [row]);
  const viewRow = savedRow ?? row;
  const approvalData = normalizeApprovalValue(viewRow.data[field._id], field);

  if (!approvalData?.steps?.length) {
    const skippedApproved = approvalData?.overallStatus === "approved";
    return (
      <div className={style.docSection}>
        <div className={style.docSectionHeader}>
          <div className={style.docSectionTitle}>{field.label || "결재선"}</div>
          {skippedApproved && (
            <span className={`${style.approvalBadge} ${style.badgeApproved}`}>
              최종 승인
            </span>
          )}
        </div>
        <div className={style.docViewValue}>
          {skippedApproved ? "결재 생략" : "-"}
        </div>
        <ApprovalProgressBlock approvalData={approvalData} />
      </div>
    );
  }

  const status = approvalData.overallStatus || "pending";
  const statusClass =
    status === "approved"
      ? style.badgeApproved
      : status === "rejected"
        ? style.badgeRejected
        : style.badgePending;
  const isApprover = isCurrentApprover(
    viewRow.data[field._id],
    currentUserId,
    field
  );
  const canCancel =
    !!onCancel &&
    canCancelLastApproval(viewRow.data[field._id], currentUserId, field);
  const hasLegacyReason =
    !approvalData.steps.some((s) => s.reason) && !!approvalData.reason;

  return (
    <div className={style.docSection}>
      <div className={style.docSectionHeader}>
        <div className={style.docSectionTitle}>{field.label || "결재선"}</div>
        <span className={`${style.approvalBadge} ${statusClass}`}>
          {overallLabel(status)}
        </span>
      </div>

      <ApprovalProgressBlock
        approvalData={approvalData}
        currentStepIndex={approvalData.currentStep}
        legacyReason={hasLegacyReason ? approvalData.reason : undefined}
      />
      <ApprovalLineEditHistory value={approvalData} />

      {isApprover && status === "pending" && (
        <div
          className={`${style.approvalReasonSection} ${style.noPrint} ${NO_PRINT_CLASS}`}
        >
          <label className={style.approvalReasonLabel} htmlFor={`approval-reason-${row._id}-${field._id}`}>
            의견 (선택)
          </label>
          <input
            id={`approval-reason-${row._id}-${field._id}`}
            className={style.approvalReasonInput}
            placeholder="승인·반려 사유"
            value={reason}
            onChange={(e) => onReasonChange(e.target.value)}
          />
          <div className={style.docSectionActions}>
            <Button type="ghost" onClick={onReject} disabled={actionsDisabled}>
              반려
            </Button>
            <Button onClick={onApprove} disabled={actionsDisabled}>
              승인
            </Button>
          </div>
          <ApprovalLineEditor
            field={field}
            row={viewRow}
            approvalData={approvalData}
            disabled={actionsDisabled}
            onSaved={(updated) => {
              setSavedRow({ ...viewRow, data: updated.data });
              onRowUpdated?.(updated);
            }}
          />
        </div>
      )}

      {canCancel && (
        <div
          className={`${style.approvalReasonSection} ${style.noPrint} ${NO_PRINT_CLASS}`}
        >
          <p className={style.approvalCancelHint}>
            직전 승인을 취소하면 결재가 그 단계로 돌아갑니다.
          </p>
          <div className={style.docSectionActions}>
            <Button
              type="ghost"
              onClick={() => onCancel?.()}
              disabled={actionsDisabled}
            >
              승인취소
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SheetApprovalDocSection;
