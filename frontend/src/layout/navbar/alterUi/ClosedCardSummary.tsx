/**
 * 취소·만료된 확인 카드에 남기는 「무엇이었는지」(#715).
 *
 * 한국어 화면은 지금처럼 카드의 요약 글을 보인다. 다른 언어 화면에서는 서버가 준 요약 글을 다 옮기지 못했고(원문을 펼쳐야 하는 글)
 * 카드에 항목 표가 있으면, 요약 대신 **카드 제목과 표**를 보인다 — 표는 누르기 전 카드에서 이미 그 언어로 그리던 것이라
 * 도구마다 요약을 따로 옮기지 않아도 같은 정보가 그 언어로 남는다. 표가 없는 카드와 요약이 다 옮겨지는 카드는 요약 글 그대로다.
 */
import type { ReactNode } from "react";
import style from "../Alter.module.scss";
import ConfirmationDetails from "./ConfirmationDetails";
import { confirmationDetails, type AlterConfirmationCard } from "./confirmationCard";
import { confirmSummary, confirmTitle } from "./confirmLabels";
import { koreanScreen } from "./say";

/** 닫힌 카드에 요약 글 대신 제목과 표를 보이는가(다른 언어 화면, 표가 있고 요약을 다 옮기지 못했을 때만). */
export const closedCardShowsTable = (card: AlterConfirmationCard | null | undefined): boolean =>
  !koreanScreen() && confirmationDetails(card).length > 0 && Boolean(confirmSummary(card?.summary, card?.i18n?.summary).original);

/** summary: 부르는 쪽이 지금처럼 만든 요약 글(답 본문에 이미 있으면 빈 값 — 그때는 아무것도 그리지 않는다). */
const ClosedCardSummary = ({ card, summary }: { card: AlterConfirmationCard; summary: ReactNode }) => {
  if (!summary) return null;
  if (!closedCardShowsTable(card)) return <div className={style.inlineNoteDetail}>{summary}</div>;
  return (
    <div className={style.inlineNoteDetail} data-closed-card="table">
      {card.title ? <div>{confirmTitle(card.title, card)}</div> : null}
      <ConfirmationDetails details={confirmationDetails(card)} card={{ ...card, choice: undefined }} />
    </div>
  );
};

export default ClosedCardSummary;
