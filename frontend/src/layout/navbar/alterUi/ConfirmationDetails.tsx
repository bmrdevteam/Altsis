import i18n from "i18n";
import { MarkdownViewer } from "components/markdown";
import style from "./ConfirmationDetails.module.scss";
import { AlterConfirmationCard, AlterConfirmationDetail } from "./confirmationCard";
import { longCardText } from "./longCardText";
import CardChoice from "./CardChoice";
import CardEdits from "./CardEdits";
import { confirmLabel, confirmNote, confirmTitle, confirmValue } from "./confirmLabels";
import { WithOriginal } from "./OriginalText";

type Props = {
  details: AlterConfirmationDetail[];
  /** 답 본문에 이미 있는 문장이면 표 아래 사실 문단을 다시 쓰지 않는다. */
  shownText?: string;
  /** 카드에 고르는 칸(공개 범위 등)이 있으면 표 아래에 그린다. */
  card?: AlterConfirmationCard;
};

/**
 * 확인 카드의 항목 표(#706). 누르기 전에 무엇이 저장되는지 값마다 훑어볼 수 있게 한다.
 * 바뀌는 항목은 바꾸기 전 값을 지운 줄로, 뒤 값을 굵게 보인다.
 * 한 가지 일만 담긴 카드는 이름과 「되돌릴 수 없음」이 카드 머리에 이미 있어 여기서 다시 쓰지 않는다.
 */
const ConfirmationDetails = ({ details, shownText = "", card }: Props) => (
  <div>
    {details.map((group, index) => (
      <div
        key={`${group.title || "item"}-${index}`}
        className={`${style.group} ${group.danger ? style.danger : ""}`}
      >
        {details.length > 1 || (group.title && group.title !== card?.title) ? (
          <div className={style.title}>
            {details.length > 1 ? `${index + 1}. ` : ""}
            {confirmTitle(group.title, group)}
            {group.danger ? i18n.t("alter:confirm.irreversibleSuffix") : ""}
          </div>
        ) : null}
        <table className={style.table}>
          <tbody>
            {group.fields.map((field) => field.long ? (
              <tr key={field.label}>
                <td colSpan={2}>
                  <div className={style.longLabel}>{confirmLabel(field.label, card, group.title, field.i18n?.label)}</div>
                  <div className={style.long} tabIndex={0}><MarkdownViewer content={longCardText(field.value)} escapeRawHtml singleTilde={false} outsideMedia="link" /></div>
                </td>
              </tr>
            ) : (
              <tr key={field.label}>
                <th scope="row">{confirmLabel(field.label, card, group.title, field.i18n?.label)}</th>
                <td>
                  {field.before !== undefined ? (
                    <>
                      <del className={style.before}>{confirmValue(field.before, field.i18n?.before)}</del>
                      <span aria-hidden> → </span>
                      <strong className={style.after}>{confirmValue(field.value, field.i18n?.value)}</strong>
                    </>
                  ) : (
                    confirmValue(field.value, field.i18n?.value)
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {group.note && !shownText.includes(group.note) ? (
          <div className={style.note}><WithOriginal parts={confirmNote(group.note, group.i18n?.note)} openWhole /></div>
        ) : null}
      </div>
    ))}
    {card?.choice ? <CardChoice cardId={card.id} choice={card.choice} /> : null}
    {card?.edits ? <CardEdits cardId={card.id} edits={card.edits} /> : null}
  </div>
);

export default ConfirmationDetails;
