/** 계정 없이 답하는 칸 하나. 서버(services/guest/answers.js)가 내보내는 종류만 온다 */
import { useTranslation } from "react-i18next";
import { MarkdownWysiwygView } from "components/markdown";
import type { TGuestField } from "hooks/useGuestAPI";
import { lastingFileUrls } from "utils/postFileUrl";
import style from "./guest.module.scss";

type Props = { field: TGuestField; value: any; /** 보기마다 남은 자리 */ seats?: Record<string, number>; /** 고치는 중이면 처음 고른 값. 자리가 없어도 그대로 둘 수 있다 */ mine?: any; onChange: (value: any) => void };

const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
const INPUT_TYPE: Record<string, string> = { text: "text", number: "number", date: "date", time: "time" };

const GuestField = ({ field, value, seats, mine, onChange }: Props) => {
  const { t } = useTranslation("forms");
  const name = `q-${field._id}`;
  if (field.type === "content") {
    return (
      <section className={style.card}>
        <MarkdownWysiwygView content={lastingFileUrls(field.content ?? "")} runApps={false} />
      </section>
    );
  }

  const options = (field.options ?? []).map(String);
  const many = field.type === "multiSelect";
  const picked: string[] = Array.isArray(value) ? value : [];
  const pick = (option: string, on: boolean) => onChange(many ? (on ? [...picked, option] : picked.filter((one) => one !== option)) : option);
  const isFull = (option: string) => seats?.[option] === 0 && ![mine].flat().includes(option);

  const body = () => {
    if (field.type === "textarea") return <textarea id={name} rows={4} maxLength={5000} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />;
    if (field.type === "select") {
      return (
        <select id={name} value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t("guest.choose")}</option>
          {options.map((option) => (
            <option key={option} value={option} disabled={isFull(option)}>
              {seats?.[option] === undefined ? option : `${option} · ${isFull(option) ? t("guest.full") : t("guest.left", { n: seats[option] })}`}
            </option>
          ))}
        </select>
      );
    }
    if (field.type === "radio" || many) {
      return options.map((option) => (
        <label key={option} className={style.choice} data-full={isFull(option) ? "" : undefined}>
          <input type={many ? "checkbox" : "radio"} name={name} checked={many ? picked.includes(option) : value === option} disabled={isFull(option)} onChange={(e) => pick(option, e.target.checked)} />
          <span>{option}</span>
          {seats?.[option] !== undefined && <small>{isFull(option) ? t("guest.full") : t("guest.left", { n: seats[option] })}</small>}
        </label>
      ));
    }
    if (field.type === "checkbox") {
      return (
        <label className={style.choice}>
          <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
          <span>{field.label}</span>
        </label>
      );
    }
    if (field.type === "rating" || field.type === "scale") {
      const steps = field.type === "rating" ? range(1, field.validation?.maxStars || 5) : range(field.validation?.min ?? 1, field.validation?.max ?? 5);
      return (
        <>
          <div className={style.steps}>
            {steps.map((step) => (
              <label key={step} className={style.step}>
                <input type="radio" name={name} checked={value === step} onChange={() => onChange(step)} />
                <span>{step}</span>
              </label>
            ))}
          </div>
          {(field.validation?.minLabel || field.validation?.maxLabel) && (
            <div className={style.ends}>
              <small>{field.validation.minLabel}</small>
              <small>{field.validation.maxLabel}</small>
            </div>
          )}
        </>
      );
    }
    if (field.type === "multiDate") {
      return (
        <>
          {picked.map((day) => (
            <button key={day} type="button" className={style.day} aria-label={t("guest.removeDay", { day })} onClick={() => onChange(picked.filter((one) => one !== day))}>
              {day} ×
            </button>
          ))}
          <input
            id={name}
            type="date"
            value=""
            min={field.validation?.minDate}
            max={field.validation?.maxDate}
            onChange={(e) => e.target.value && !picked.includes(e.target.value) && onChange([...picked, e.target.value].sort())}
          />
        </>
      );
    }
    return (
      <input
        id={name}
        type={INPUT_TYPE[field.type]}
        maxLength={field.type === "text" ? 500 : undefined}
        {...(field.type === "date" ? { min: field.validation?.minDate, max: field.validation?.maxDate } : {})}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  };

  const isGroup = ["radio", "multiSelect", "checkbox", "rating", "scale"].includes(field.type);
  const title = (
    <>
      {field.label} {field.required && <em aria-label={t("guest.required")}>*</em>}
    </>
  );
  return isGroup ? (
    <fieldset className={style.card}>
      <legend>{title}</legend>
      {body()}
    </fieldset>
  ) : (
    <div className={style.card}>
      <label htmlFor={name}>{title}</label>
      {body()}
    </div>
  );
};

export default GuestField;
