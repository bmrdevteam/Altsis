import { useState } from "react";
import style from "../Alter.module.scss";
import { cardChoiceOf, pickCardChoice, usableChoice } from "./cardChoice";
import { confirmLabel } from "./confirmLabels";

type Props = { cardId: string; choice: unknown };

/** 확인 카드의 고르는 칸(공개 범위 등). 고른 것은 확인을 누를 때 함께 보낸다. */
const CardChoice = ({ cardId, choice }: Props) => {
  const shown = usableChoice(choice);
  const [value, setValue] = useState(() => cardChoiceOf(cardId) || shown?.value || shown?.options[0]?.key || "");
  if (!shown) return null;
  return (
    <label className={style.confirmDetailNote}>
      {confirmLabel(shown.label)}{" "}
      <select
        value={value}
        onChange={(e) => {
          pickCardChoice(cardId, e.target.value);
          setValue(e.target.value);
        }}
      >
        {shown.options.map((opt) => (
          <option key={opt.key} value={opt.key}>
            {confirmLabel(opt.label)}
          </option>
        ))}
      </select>
    </label>
  );
};

export default CardChoice;
