import i18n from "i18n";
import type { ReactNode } from "react";
import { confirmLook } from "./cardTone";
import ClosedCardSummary from "./ClosedCardSummary";
import ConfirmationDetails from "./ConfirmationDetails";
import { confirmationBusyLine, confirmationCardState, confirmationDetails, confirmationIsDanger, type AlterConfirmationCard } from "./confirmationCard";
import { confirmTitle, runButtonName, runWord } from "./confirmLabels";
import OriginalText from "./OriginalText";
import SaveCheckRow from "./SaveCheckRow";
import ToneCard, { ToneEnd } from "./ToneCard";
import tone from "./ToneCard.module.scss";

type Props = {
  card: AlterConfirmationCard;
  /** 답 본문. 카드의 사실이 본문에 이미 있으면 다시 쓰지 않는다. */
  shownText: string;
  /** 답 본문에 없는 카드 요약(있을 때만) */
  summary: ReactNode;
  busy: boolean;
  error?: string;
  errorOriginal?: string;
  disabled?: boolean;
  seasonId?: string;
  onProceed: () => void;
  onCancel: () => void;
  onUndo: (text: string) => void;
  /** 초안을 화면에 넣는 확인(before_apply). 초안 카드가 그 일을 맡으면 없다. */
  apply?: { label: string; run: () => void };
};

/**
 * 저장하기 전에 확인하는 카드의 일생: 저장 전(무엇이 저장되는지와 진행·취소) → 취소·만료(한 줄) → 저장 뒤 확인 안 됨(한 줄).
 * 저장 전이라는 것은 이름 아래에 늘 보이므로, 답 문장이 「저장했습니다」라고 해도 카드가 사실을 말한다.
 */
const ConfirmCard = ({ card, shownText, summary, busy, error, errorOriginal, disabled, seasonId, onProceed, onCancel, onUndo, apply }: Props) => {
  const state = confirmationCardState(card);
  if (state === "consumed") return <SaveCheckRow card={card} seasonId={seasonId} disabled={disabled} onUndo={onUndo} />;
  if (state === "running") {
    return (
      <ToneCard
        {...confirmLook(card.skillId, false)}
        title={card.title ? confirmTitle(card.title, card) : i18n.t("alter:card.runSkill")}
        sub={confirmationBusyLine(card)}
        live
        progress="busy"
      />
    );
  }
  if (state === "unknown") return <ToneEnd tone="closed" icon="close" text={i18n.t("alter:card.unknown")} />;
  if (state === "cancelled" || state === "expired") {
    const closed = state === "expired" ? "expired" : card.replaced ? "replaced" : summary ? "cancelledUnapplied" : "cancelled";
    return (
      <ToneEnd tone="closed" icon="close" text={i18n.t(`alter:card.${closed}`)}>
        <ClosedCardSummary card={card} summary={summary} />
      </ToneEnd>
    );
  }
  if (state === "absent" || (state === "apply" && !apply)) return null;

  const danger = confirmationIsDanger(card);
  const details = state === "pending" ? confirmationDetails(card) : [];
  const name = state === "pending" ? runButtonName(card) : apply?.label;
  return (
    <ToneCard
      {...confirmLook(card.skillId, danger)}
      title={card.title ? confirmTitle(card.title, card) : i18n.t("alter:card.runSkill")}
      sub={busy ? confirmationBusyLine(card) : i18n.t(danger ? "alter:confirm.irreversible" : "alter:card.beforeSave")}
      ariaLabel={name}
      live={busy}
      progress={busy ? "busy" : undefined}
      actions={
        <>
          <button type="button" className={tone.soft} disabled={busy} onClick={onCancel}>
            {i18n.t("alter:ui.cancel")}
          </button>
          <button type="button" className={`${tone.primary} ${danger ? tone.primaryDanger : ""}`} aria-label={name} aria-busy={busy} disabled={busy} onClick={state === "pending" ? onProceed : apply?.run}>
            {state === "pending" ? runWord(card) : name}
          </button>
        </>
      }
    >
      {error ? (
        <div className={`${tone.note} ${tone.need}`} role="alert">
          {error}
          <OriginalText text={errorOriginal} />
        </div>
      ) : null}
      {details.length || (state === "pending" && (card.choice || card.edits)) ? (
        <ConfirmationDetails details={details} shownText={shownText} card={card} />
      ) : state === "pending" && summary ? (
        <div className={tone.note}>{summary}</div>
      ) : null}
    </ToneCard>
  );
};

export default ConfirmCard;
