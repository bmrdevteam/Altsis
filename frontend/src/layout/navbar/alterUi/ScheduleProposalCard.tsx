/**
 * 되풀이 알림(루틴) 제안 카드(AlterPanel에서 옮김: 큰 파일 래칫).
 * 취소한 카드도 다른 확인 카드처럼 「무엇을 취소했는지」를 남긴다(#715와 같게 — 전에는 흔적 없이 사라졌다).
 */
import i18n from "i18n";
import { describeAlterRoutine } from "utils/alterScheduleLabel";
import style from "../Alter.module.scss";
import { scheduleCardText, type TScheduleProposal } from "./scheduleProposal";

type Props = { proposal: TScheduleProposal; saved?: boolean; dismissed?: boolean; onConfirm: () => void; onDismiss: () => void };

const ScheduleProposalCard = ({ proposal, saved, dismissed, onConfirm, onDismiss }: Props) => {
  const text = scheduleCardText(proposal);
  const what = proposal.action === "create" ? describeAlterRoutine(proposal) : text.line;
  if (dismissed) {
    return (
      <div className={style.inlineNote} data-schedule-card="dismissed">
        {i18n.t("alter:card.cancelledUnapplied")}
        <div className={style.inlineNoteDetail}>{[text.heading, what].filter(Boolean).join(" · ")}</div>
      </div>
    );
  }
  return (
    <div className={style.scheduleCard}>
      <div className={style.scheduleCardTitle}>{text.heading}</div>
      {proposal.action === "create" ? (
        <>
          <div>{what}</div>
          <div className={style.scheduleCardPrompt}>{proposal.prompt}</div>
        </>
      ) : (
        <div>{what}</div>
      )}
      {saved ? (
        <div>{text.done}</div>
      ) : (
        <div className={style.scheduleCardActions}>
          <button type="button" onClick={onConfirm}>
            {text.confirm}
          </button>
          <button type="button" onClick={onDismiss}>
            {i18n.t("alter:ui.cancel")}
          </button>
        </div>
      )}
    </div>
  );
};

export default ScheduleProposalCard;
