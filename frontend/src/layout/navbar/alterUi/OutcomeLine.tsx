/**
 * 턴 결과 상태 줄(계획 2단계). 서버가 정한 상태(backend core/turnOutcome.js)로 그린다.
 * 답 문장이 「저장했습니다」라고 해도 이 줄이 사실을 말한다.
 */
import i18n from "i18n";
import style from "../Alter.module.scss";

export type TTurnOutcome = { state: "pending" | "asked" | "drafted" | "unsaved" | "read" | "stopped"; card?: string };

/** 상태 줄 글. 저장 전인 일은 확인 카드가 이름 아래에 「저장 전」이라 보이므로 여기서 말하지 않는다. */
export const outcomeLineText = (outcome: TTurnOutcome | null | undefined) => {
  if (outcome?.state === "unsaved") return i18n.t("alter:outcome.unsaved");
  return outcome?.state === "stopped" ? i18n.t("alter:panel.stopped") : ""; // 쓰다가 멈춘 답(서버가 쓴 데까지 남긴다)
};

const OutcomeLine = ({ outcome }: { outcome?: TTurnOutcome | null }) => {
  const text = outcomeLineText(outcome);
  return text ? <div className={style.outcomeLine} role="status">{text}</div> : null;
};

export default OutcomeLine;
