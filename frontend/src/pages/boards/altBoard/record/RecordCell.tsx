import { useTranslation } from "react-i18next";
import type { TSchoolFormArchiveField } from "types/schools";

type Props = {
  field: TSchoolFormArchiveField;
  value: string;
  /** 양식의 최대 글자 수를 넘음 */ over: boolean;
  disabled: boolean;
  onChange: (text: string) => void;
};

/** 넣기 전에 고치는 칸. 기록 양식의 종류를 따른다 */
const RecordCell = ({ field, value, over, disabled, onChange }: Props) => {
  const { t } = useTranslation("forms");
  if (field.type === "select") {
    return (
      <select
        aria-label={field.label}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{t("record.none")}</option>
        {(field.options ?? []).map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  }
  if (field.type === "input-number")
    return (
      <input
        type="number"
        aria-label={field.label}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  return (
    <>
      <textarea
        rows={2}
        aria-label={field.label}
        aria-invalid={over || undefined}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
      {over && (
        <small role="alert">{t("record.over", { n: field.maxBytes })}</small>
      )}
    </>
  );
};

export default RecordCell;
