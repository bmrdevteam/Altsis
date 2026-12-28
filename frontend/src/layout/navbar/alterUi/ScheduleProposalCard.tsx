/**
 * 되풀이 알림(루틴) 제안 카드(AlterPanel에서 옮김: 큰 파일 래칫).
 * 취소한 카드도 다른 확인 카드처럼 「무엇을 취소했는지」를 남긴다(#715와 같게 — 전에는 흔적 없이 사라졌다).
 */
import i18n from "i18n";
import { describeAlterRoutine } from "utils/alterScheduleLabel";
import AnswerIcon from "./answerIcons";
import { scheduleCardText, type TScheduleProposal } from "./scheduleProposal";
import ToneCard, { ToneEnd } from "./ToneCard";
import tone from "./ToneCard.module.scss";

type Props = { proposal: TScheduleProposal; saved?: boolean; dismissed?: boolean; onConfirm: () => void; onDismiss: () => void };

const ScheduleProposalCard = ({ proposal, saved, dismissed, onConfirm, onDismiss }: Props) => {
  const text = scheduleCardText(proposal);
  const what = proposal.action === "create" ? describeAlterRoutine(proposal) : text.line;
  if (dismissed) {
    return (
      <div data-schedule-card="dismissed">
        <ToneEnd tone="closed" icon="close" text={i18n.t("alter:card.cancelledUnapplied")}>
          <div className={tone.endNote}>{[text.heading, what].filter(Boolean).join(" · ")}</div>
        </ToneEnd>
      </div>
    );
  }
  if (saved) return <ToneEnd tone="done" icon="check" text={[text.done, what].filter(Boolean).join(" · ")} />;
  return (
    <ToneCard
      tone="event"
      icon="calendar"
      title={text.heading}
      sub={what}
      ariaLabel={text.heading}
      actions={
        <>
          <button type="button" className={tone.round} aria-label={i18n.t("alter:ui.cancel")} title={i18n.t("alter:ui.cancel")} onClick={onDismiss}>
            <AnswerIcon name="close" />
          </button>
          <button type="button" className={tone.primary} onClick={onConfirm}>
            {text.confirm}
          </button>
        </>
      }
    >
      {proposal.action === "create" ? <p className={tone.note}>{proposal.prompt}</p> : null}
    </ToneCard>
  );
};

export default ScheduleProposalCard;
