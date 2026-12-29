import { useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { countKey } from "i18n/countKey";
import { basicMessage, cardEditsOf, editCard, usableEdits } from "./cardEdits";
import style from "./CardEdits.module.scss";

type Props = { cardId: string; edits: unknown };

/** 확인 카드의 고치는 칸: 받는 사람을 빼고, 보낼 글을 고친다. 한 명과 글 한 자는 남긴다. */
const CardEdits = ({ cardId, edits }: Props) => {
  const shown = usableEdits(edits);
  const everyone = shown?.people || [];
  const [people, setPeople] = useState(() => cardEditsOf(cardId)?.people || everyone.map((one) => one.key));
  const basic = shown?.message ? basicMessage(shown.message) : "";
  const [message, setMessage] = useState(() => cardEditsOf(cardId)?.message ?? basic);
  if (!shown) return null;

  const pick = (next: string[]) => {
    setPeople(next);
    editCard(cardId, { people: next });
  };
  const write = (next: string) => {
    setMessage(next);
    // 고치지 않은 글은 보내지 않는다: 서버가 받는 사람의 언어로 기본 글을 보낸다.
    editCard(cardId, { message: next.trim() && next.trim() !== basic ? next : undefined });
  };

  return (
    <div className={style.edits}>
      {everyone.length ? (
        <div>
          <div className={style.head}>
            <span>{i18n.t(countKey("alter:confirm.edit.people", people.length), { n: people.length })}</span>
            {people.length < everyone.length ? (
              <button type="button" className={style.reset} onClick={() => pick(everyone.map((one) => one.key))}>
                {i18n.t("alter:confirm.edit.everyone")}
              </button>
            ) : null}
          </div>
          <ul className={style.people}>
            {everyone
              .filter((one) => people.includes(one.key))
              .map((one) => (
                <li key={one.key}>
                  {one.label}
                  {people.length > 1 ? (
                    <button type="button" aria-label={i18n.t("alter:confirm.edit.remove", { name: one.label })} onClick={() => pick(people.filter((key) => key !== one.key))}>
                      <Svg type="x" width="12px" height="12px" />
                    </button>
                  ) : null}
                </li>
              ))}
          </ul>
        </div>
      ) : null}
      {shown.message ? (
        <label className={style.message}>
          <span className={style.head}>{i18n.t("alter:confirm.edit.message")}</span>
          <textarea
            value={message}
            maxLength={shown.message.max}
            rows={3}
            onChange={(e) => write(e.target.value)}
            onBlur={() => (message.trim() ? undefined : setMessage(basic))}
          />
        </label>
      ) : null}
    </div>
  );
};

export default CardEdits;
