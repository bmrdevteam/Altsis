import type { TAltFormField } from "types/altForm";
import DepositCard from "./DepositCard";
import { amountText } from "./depositAccount";
import { pickedOptions, priceAt, totalOf } from "./depositChoices";
import style from "./deposit.module.scss";

type Props = {
  field: TAltFormField;
  value: unknown;
  disabled?: boolean;
  onChange: (value: string | string[]) => void;
};

/** 금액을 고르는 입금 계좌. 고르기 전과 낼 돈이 없을 때는 계좌를 누를 수 없다. */
const DepositChoice = ({ field, value, disabled, onChange }: Props) => {
  const many = field.type === "multiSelect";
  const picked = pickedOptions(value);
  const total = totalOf(field, value);

  const toggle = (option: string) => {
    if (!many) return onChange(option);
    const next = picked.includes(option) ? picked.filter((v) => v !== option) : [...picked, option];
    return onChange((field.options || []).filter((v) => next.includes(v)));
  };

  return (
    <div className={style.choices}>
      {(field.options || []).map((option, index) => {
        const price = priceAt(field, index);
        return (
          <label key={index} className={style.choice}>
            <input
              type={many ? "checkbox" : "radio"}
              name={`field-${field._id}`}
              checked={picked.includes(option)}
              onChange={() => toggle(option)}
              disabled={disabled}
            />
            <span className={style.choiceName}>{option}</span>
            {price !== undefined && <span className={style.choicePrice}>{amountText(price)}</span>}
          </label>
        );
      })}
      {field.deposit && <DepositCard label={field.label} value={{ ...field.deposit, amount: total }} idle={!picked.length || total === 0} />}
    </div>
  );
};

export default DepositChoice;
