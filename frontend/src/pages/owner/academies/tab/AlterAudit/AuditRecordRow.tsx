/** 감사 기록 한 줄. 날짜별 목록과 작업별 목록이 같이 쓴다(#879 Q3). */
import i18n from "i18n";
import { TAlterAuditRecord } from "types/alterAudits";
import { checkLabel, decisionLabel, formatAuditClock, reasonLabel, skillLabel } from "./alterAuditModel";
import style from "./Index.module.scss";

/** 계획을 적은 첫 카드는 0, 이어 한 단계는 계획의 단계 번호다(planRedeem.auditStep). */
const stepLabel = (stepId: string) => (stepId === "0" ? i18n.t("owner:audit.firstRequest") : i18n.t("owner:audit.step", { n: stepId }));

type Props = {
  row: TAlterAuditRecord;
  isOwner?: boolean;
  /** 작업별 목록이면 단계 번호를 앞에 보인다. */
  showStep?: boolean;
};

const AuditRecordRow = ({ row, isOwner = false, showStep = false }: Props) => {
  const check = checkLabel(row.check);
  const reason = reasonLabel(row);
  return (
    <li className={style.record}>
      <span className={style.recordTime}>{formatAuditClock(row.createdAt)}</span>
      <div className={style.recordBody}>
        <div className={style.recordLine}>
          {showStep && row.stepId ? <span className={style.recordStep}>{stepLabel(row.stepId)}</span> : null}
          <span className={style.recordWho}>{row.userName || row.userId || "-"}</span>
          <span className={style.recordSkill}>{skillLabel(row.skillId)}</span>
          <span className={`${style.decision} ${row.decision === "deny" ? style.decisionDeny : ""}`}>
            {decisionLabel(row.decision)}
          </span>
          {check ? (
            <span className={`${style.decision} ${row.check === "ok" ? "" : style.decisionDeny}`}>{check}</span>
          ) : null}
        </div>
        {(row.compare || reason) && (
          <div className={style.recordSub}>
            {reason && <span className={style.reason}>{reason}</span>}
            {row.compare && <span className={style.query}>{row.compare}</span>}
          </div>
        )}
      </div>
      {isOwner && typeof row.costEstimate === "number" && (
        <span className={style.recordCost}>{row.costEstimate}</span>
      )}
    </li>
  );
};

export default AuditRecordRow;
