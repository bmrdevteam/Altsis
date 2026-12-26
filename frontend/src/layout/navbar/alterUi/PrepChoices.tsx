import style from "../Alter.module.scss";

type TChoice = { label: string; on: boolean; pick: () => void };

/** 설정 카드에서 하나를 고르는 줄 */
const PrepChoices = ({ name, items }: { name: string; items: TChoice[] }) => (
  <div className={style.refList}>
    {items.map(({ label, on, pick }) => (
      <label key={label} className={style.refRow}>
        <input type="radio" name={name} checked={on} onChange={pick} />
        <span>{label}</span>
      </label>
    ))}
  </div>
);

export default PrepChoices;
