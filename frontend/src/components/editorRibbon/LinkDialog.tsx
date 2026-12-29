import { FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import Popup from "components/popup/Popup";
import style from "./dialog.module.scss";

const OPENABLE = /^(?:https?:\/\/|mailto:|tel:)/i;
/** 적은 주소를 열 수 있는 주소로. 빈 글이면 null */
export const urlOf = (typed: string): string | null => {
  const text = typed.trim();
  if (!text || /^\w+:$|^https?:\/\/$/i.test(text)) return null;
  return OPENABLE.test(text) ? text : `https://${text.replace(/^[a-z]+:\/*/i, "")}`;
};

/** 누르면 갈 곳: 주소, 또는 같은 파일 안의 자리(발표의 쪽, 시트) */
export type TLinkGoal = { url: string } | { place: string };
type Props = {
  goal: TLinkGoal | null;
  /** 같은 파일 안에서 갈 수 있는 자리 */
  places: { id: string; name: string }[];
  onPick: (goal: TLinkGoal | null) => void;
  /** 걸려 있는 링크를 연다 */
  onOpen?: () => void;
  onClose: () => void;
};

/** 고른 것에 링크를 거는 창. 발표와 시트가 함께 쓴다 */
const LinkDialog = ({ goal, places, onPick, onOpen, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const [place, setPlace] = useState(goal && "place" in goal ? goal.place : "");
  const [typed, setTyped] = useState(goal && "url" in goal ? goal.url : "");
  const url = urlOf(typed);
  const next: TLinkGoal | null = place ? { place } : url ? { url } : null;
  const done = (work: () => void) => () => {
    work();
    onClose();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (next) done(() => onPick(next))();
  };
  return (
    <Popup title={t("site.link")} setState={onClose} closeBtn style={{ maxWidth: "400px", width: "100%" }}>
      <form className={style.form} onSubmit={submit}>
        <select aria-label={t("slides.linkTo")} value={place} onChange={(event) => setPlace(event.target.value)}>
          <option value="">{t("slides.linkUrl")}</option>
          {places.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <>{!place && <input aria-label={t("slides.linkUrl")} placeholder="https://" value={typed} autoFocus onChange={(event) => setTyped(event.target.value)} />}</>
        <div className={style.actions}>
          <>
            {goal && (
              <button type="button" onClick={done(() => onPick(null))}>
                {t("link.remove")}
              </button>
            )}
            {goal && onOpen && (
              <button type="button" onClick={done(onOpen)}>
                {t("sheet.linkOpen")}
              </button>
            )}
          </>
          <button type="submit" data-main disabled={!next}>
            {t("c.apply")}
          </button>
        </div>
      </form>
    </Popup>
  );
};

export default LinkDialog;
