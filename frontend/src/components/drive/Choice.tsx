/** 설명이 붙은 라디오 하나(같은 이름·보드에 두기 창). */
import style from "./drive.module.scss";

type Props = { name: string; label: string; desc?: string; checked: boolean; onPick: () => void };

const Choice = ({ name, label, desc, checked, onPick }: Props) => (
  <label className={`${style.choice} ${checked ? style.choiceOn : ""}`}>
    <input type="radio" name={name} checked={checked} onChange={onPick} />
    <span>
      <strong>{label}</strong>
      {desc && <small>{desc}</small>}
    </span>
  </label>
);

export default Choice;
