/**
 * 턴 결과 상태 줄(계획 2단계). 서버가 정한 상태(backend core/turnOutcome.js)로 그린다.
 * 답 문장이 「저장했습니다」라고 해도 이 줄이 사실을 말한다: 카드를 누르기 전이면 「아직 저장하지 않았어요」.
 */
import i18n from "i18n";
import { koreanScreen } from "./say";
import style from "../Alter.module.scss";

export type TTurnOutcome = { state: "pending" | "asked" | "drafted" | "unsaved" | "read"; card?: string };

/**
 * 상태 줄 글. 보일 줄이 없으면 빈 글. 카드를 누른 뒤(cardPending false)에는 카드가 결과를 보이므로 그리지 않는다.
 * button: 그 카드의 실행 단추 이름(confirmLabels.ts runButtonName). 다른 언어 화면은 서버의 한국어 카드 글(제목 — 요약)을 끼우지 않고
 * 화면에 있는 단추 이름을 그대로 말한다. 한국어 화면은 서버가 준 카드 글 그대로다(글자를 바꾸지 않는다).
 */
export const outcomeLineText = (outcome: TTurnOutcome | null | undefined, cardPending: boolean, button = "") => {
  if (outcome?.state === "pending" && cardPending) {
    if (button && !koreanScreen()) return i18n.t("alter:outcome.pendingButton", { button });
    return outcome.card ? i18n.t("alter:outcome.pendingCard", { card: outcome.card }) : i18n.t("alter:outcome.pending");
  }
  if (outcome?.state === "unsaved") return i18n.t("alter:outcome.unsaved");
  return "";
};

const OutcomeLine = ({ outcome, cardPending, button }: { outcome?: TTurnOutcome | null; cardPending: boolean; button?: string }) => {
  const text = outcomeLineText(outcome, cardPending, button);
  return text ? <div className={style.outcomeLine} role="status">{text}</div> : null;
};

export default OutcomeLine;
