import i18n from "i18n";
import { useTranslation } from "react-i18next";
import style from "./altBoard.module.scss";

export type TApprovalDecision = "approved" | "rejected" | "cancelled";

/** 의견 없이 반려하려 하면 안내하고 false를 준다. 서버도 같은 규칙으로 막는다(utils/approvalLine.js). */
export const confirmDecisionReason = (status: TApprovalDecision, reason: string): boolean => {
  if (status !== "rejected" || reason.trim()) return true;
  window.alert(i18n.t("forms:approvalView.reasonRequired"));
  return false;
};

type Props = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

/** 결재 의견 칸. 결재하는 화면이 여럿이라 이름(「의견 (반려 시 필수)」)을 한 곳에서 정한다. */
const ApprovalReasonField = ({ id, value, onChange, disabled }: Props) => {
  const { t } = useTranslation("forms");
  return (
    <>
      <label className={style.approvalReasonLabel} htmlFor={id}>
        {t("approvalView.comment")}
      </label>
      <input
        id={id}
        className={style.approvalReasonInput}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      />
    </>
  );
};

export default ApprovalReasonField;
