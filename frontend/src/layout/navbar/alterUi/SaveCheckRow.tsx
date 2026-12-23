/**
 * 저장했지만 다시 읽어 확인되지 않은 카드 아래 줄(#879 Q1 B).
 * "다시 확인"은 저장하지 않고 같은 확인만 다시 돌린다(POST action=recheck).
 * "되돌리기"는 저장하지 않고 대화로 되돌려 달라고 요청한다. 되돌리는 쓰기도 확인 카드를 거친다.
 */
import i18n from "i18n";
import { useState } from "react";
import style from "../Alter.module.scss";
import { redeemConfirmation } from "./confirmationApi";
import { saveUnconfirmed, type AlterConfirmationCard } from "./confirmationCard";

export const UNDO_REQUEST = "방금 저장한 내용을 저장하기 전으로 되돌려 줘";

type Props = {
  card: AlterConfirmationCard;
  seasonId?: string;
  disabled?: boolean;
  onUndo: (text: string) => void;
};

const SaveCheckRow = ({ card, seasonId, disabled, onUndo }: Props) => {
  const [check, setCheck] = useState(card.saveCheck);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  if (!saveUnconfirmed(card.saveCheck) && !note) return null;

  const recheck = async () => {
    setBusy(true);
    try {
      const data = await redeemConfirmation(card.id, "recheck", seasonId);
      setCheck(data.check);
      setNote(data.message || "");
    } catch (err) {
      setNote(err instanceof Error ? err.message : i18n.t("alter:save.recheckFailed"));
    } finally {
      setBusy(false);
    }
  };

  const unsure = saveUnconfirmed(check);
  return (
    <div className={style.inlineActions} role="status" aria-live="polite">
      <div className={style.inlineActionsText}>{note || (unsure ? i18n.t("alter:save.unconfirmed") : "")}</div>
      {unsure ? (
        <div className={style.inlineButtons}>
          <button type="button" className={style.inlineSecondary} disabled={busy || disabled} onClick={() => void recheck()}>
            {busy ? i18n.t("alter:save.checking") : i18n.t("alter:save.recheck")}
          </button>
          <button type="button" className={style.inlineSecondary} disabled={busy || disabled} onClick={() => onUndo(UNDO_REQUEST)}>
            {i18n.t("alter:save.undo")}
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default SaveCheckRow;
