/**
 * 저장했지만 다시 읽어 확인되지 않은 카드 아래 줄(#879 Q1 B).
 * "다시 확인"은 저장하지 않고 같은 확인만 다시 돌린다(POST action=recheck).
 * "되돌리기"는 저장하지 않고 대화로 되돌려 달라고 요청한다. 되돌리는 쓰기도 확인 카드를 거친다.
 */
import i18n from "i18n";
import { useState } from "react";
import { redeemConfirmation } from "./confirmationApi";
import { saveUnconfirmed, type AlterConfirmationCard } from "./confirmationCard";
import OriginalText from "./OriginalText";
import { systemParts, type TSystemParts } from "./say";
import { ToneEnd } from "./ToneCard";
import tone from "./ToneCard.module.scss";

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
  const [note, setNote] = useState<TSystemParts>({ text: "" });
  if (!saveUnconfirmed(card.saveCheck) && !note.text) return null;

  const recheck = async () => {
    setBusy(true);
    try {
      const data = await redeemConfirmation(card.id, "recheck", seasonId);
      setCheck(data.check);
      // 다시 확인한 결과 글. 다른 언어 화면은 종류의 글로, 옮기지 못한 사실(무엇이 맞지 않는지)은 원문을 펼쳐 볼 수 있게 둔다.
      setNote(systemParts(data.message, data.said?.[0], i18n.t(saveUnconfirmed(data.check) ? "alter:save.unconfirmed" : "alter:save.rechecked")));
    } catch (err) {
      const failed = err as (Error & { original?: string }) | null;
      setNote({ text: failed instanceof Error ? failed.message : i18n.t("alter:save.recheckFailed"), ...(failed?.original ? { original: failed.original } : {}) });
    } finally {
      setBusy(false);
    }
  };

  const unsure = saveUnconfirmed(check);
  return (
    <div role="status" aria-live="polite">
      <ToneEnd
        tone={unsure ? "danger" : "done"}
        icon={unsure ? "replay" : "check"}
        text={note.text || (unsure ? i18n.t("alter:save.unconfirmed") : "")}
        action={
          unsure ? (
            <>
              <button type="button" className={tone.link} disabled={busy || disabled} onClick={() => void recheck()}>
                {busy ? i18n.t("alter:save.checking") : i18n.t("alter:save.recheck")}
              </button>
              <button type="button" className={tone.link} disabled={busy || disabled} onClick={() => onUndo(UNDO_REQUEST)}>
                {i18n.t("alter:save.undo")}
              </button>
            </>
          ) : null
        }
      >
        <OriginalText text={note.original} />
      </ToneEnd>
    </div>
  );
};

export default SaveCheckRow;
