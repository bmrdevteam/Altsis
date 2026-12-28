import card from "./ToneCard.module.scss";

export type TPrepChoice = { key?: string; label: string; /** 접힌 줄에 보일 짧은 이름 */ short?: string; on: boolean; pick: () => void; disabled?: boolean };

type Props = {
  /** 있으면 하나만 고르는 칩(라디오), 없으면 켜고 끄는 칩(체크) */
  name?: string;
  items: TPrepChoice[];
};

const Chip = ({ name, label, on, pick, disabled }: Omit<TPrepChoice, "key" | "short"> & { name?: string }) => (
  <label className={card.chip}>
    <input type={name ? "radio" : "checkbox"} name={name} checked={on} disabled={disabled} onChange={pick} />
    <span>{label}</span>
  </label>
);

/** 설정 카드의 고르는 칩 묶음. 속은 라디오·체크라 키보드로도 그대로 고른다. */
const PrepChoices = ({ name, items }: Props) => (
  <div className={card.chips}>
    {items.map(({ key, short: _short, ...item }) => (
      <Chip key={key || item.label} name={name} {...item} />
    ))}
  </div>
);

export default PrepChoices;
