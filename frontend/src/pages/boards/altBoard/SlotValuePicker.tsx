import { useState } from "react";
import { useTranslation } from "react-i18next";
import TimePicker from "components/timePicker/TimePicker";
import { TAltFormField } from "types/altForm";
import { dayKeysBetween } from "./formDates";
import { clockValues, numberValues } from "./slotValues";
import board from "./altBoard.module.scss";
import style from "./signup.module.scss";

type Props = { field: TAltFormField; values: string[]; onChange: (values: string[]) => void };

/** 「자리 만들기」의 문항 하나: 보기는 누르고, 날짜·시각·숫자는 범위로, 글은 쉼표로 적는다. */
const SlotValuePicker = ({ field, values, onChange }: Props) => {
  const { t } = useTranslation("forms");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [step, setStep] = useState(field.type === "time" ? "20" : "1");
  const label = (part: string) => `${field.label} ${part}`;

  /** 범위 칸 하나가 바뀔 때마다 값을 다시 만든다(「적용」을 따로 누르지 않아도 된다). */
  const applyRange = (nextFrom: string, nextTo: string, nextStep: string) => {
    setFrom(nextFrom);
    setTo(nextTo);
    setStep(nextStep);
    if (nextFrom === "" || nextTo === "") return onChange([]);
    if (field.type === "date" || field.type === "multiDate") return onChange(dayKeysBetween(nextFrom, nextTo));
    if (field.type === "time") return onChange(clockValues(nextFrom, nextTo, Number(nextStep)));
    onChange(numberValues(Number(nextFrom), Number(nextTo), Number(nextStep)));
  };

  if (field.options?.length) {
    return (
      <div className={style.toggles} role="group" aria-label={field.label}>
        {field.options.map((option) => (
          <button
            key={option}
            type="button"
            className={`${style.toggle} ${values.includes(option) ? style.toggleOn : ""}`}
            aria-pressed={values.includes(option)}
            onClick={() => onChange(field.options!.filter((one) => (one === option ? !values.includes(one) : values.includes(one))))}
          >
            {option}
          </button>
        ))}
      </div>
    );
  }

  if (field.type === "text") {
    return (
      <input
        className={board.fieldInput}
        placeholder={t("slots.valuesPlaceholder")}
        aria-label={field.label}
        onChange={(e) => onChange(Array.from(new Set(e.target.value.split(",").map((value) => value.trim()).filter(Boolean))))}
      />
    );
  }

  const isTime = field.type === "time";
  const inputType = field.type === "number" ? "number" : "date";
  const ends = [
    { part: t("slots.from"), value: from, set: (value: string) => applyRange(value, to, step) },
    { part: t("slots.to"), value: to, set: (value: string) => applyRange(from, value, step) },
  ];
  return (
    <div className={style.range}>
      {ends.map(({ part, value, set }) =>
        isTime ? (
          <div key={part} role="group" aria-label={label(part)}>
            <TimePicker value={value} onChange={set} />
          </div>
        ) : (
          <input key={part} type={inputType} className={board.fieldInput} aria-label={label(part)} placeholder={part} value={value} onChange={(e) => set(e.target.value)} />
        )
      )}
      {inputType !== "date" || isTime ? (
        <label className={style.step}>
          <input type="number" min={1} className={style.number} value={step} onChange={(e) => applyRange(from, to, e.target.value)} />
          {t(isTime ? "slots.everyMinutes" : "slots.every")}
        </label>
      ) : null}
    </div>
  );
};

export default SlotValuePicker;
