/** 만드는 화면의 칸 설정: 사람(학생만), 숫자(자동 계산), 응답 문서(표로 쓰기와 금액 칸) */
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Segmented } from "components/panel/Panel";
import type { TAltFormField } from "types/altForm";
import { isTableField, readTable, TCalc, TProduct } from "utils/activityCalc";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import style from "./fieldAnswerSettings.module.scss";

type Props = { field: TAltFormField; fields: TAltFormField[]; onChange: (validation: TAltFormField["validation"]) => void };

const without = (validation: TAltFormField["validation"], key: string) => {
  const { [key]: _removed, ...rest } = validation || {};
  return rest;
};

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className={style.row}>
    <span>{label}</span>
    {children}
  </div>
);

type PickProps = { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void };
const Pick = ({ label, value, options, onChange }: PickProps) => {
  const { t } = useTranslation("forms");
  return (
    <select aria-label={label} title={label} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{t("builder.calc.pick")}</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
};

export const PeopleSettings = ({ field, onChange }: Props) => {
  const { t } = useTranslation("forms");
  const people = field.validation?.people === "student" ? "student" : "anyone";
  return (
    <Row label={t("builder.people.label")}>
      <Segmented
        label={t("builder.people.label")}
        value={people}
        options={(["anyone", "student"] as const).map((value) => ({ value, label: t(`builder.people.${value}`) }))}
        onChange={(next) => onChange(next === "student" ? { ...field.validation, people: next } : without(field.validation, "people"))}
      />
    </Row>
  );
};

const columnsOf = (field: TAltFormField) => readTable(field.content)?.heads.filter(Boolean) || [];

export const CalcSettings = ({ field, fields, onChange }: Props) => {
  const { t } = useTranslation("forms");
  const calc = field.validation?.calc as TCalc | undefined;
  const columns = fields
    .filter((one) => one.type === "docResponse")
    .flatMap((one) => columnsOf(one).map((column) => ({ value: JSON.stringify([one._id, column]), label: `${one.label} › ${column}` })));
  const numbers = fields.filter((one) => one.type === "number" && one._id !== field._id).map((one) => ({ value: one._id, label: one.label }));
  const set = (next: TCalc) => onChange({ ...field.validation, calc: next });
  if (!calc && !columns.length && numbers.length < 2) return null; // 셈할 것이 없는 활동
  const isSum = calc?.op === "sum";
  return (
    <div className={style.rows}>
      <Row label={t("builder.calc.label")}>
        <Segmented
          label={t("builder.calc.label")}
          value={calc?.op ?? "write"}
          options={[
            { value: "write", label: t("builder.calc.write") },
            { value: "sum", label: t("builder.calc.sum"), disabled: !columns.length && !isSum },
            { value: "minus", label: t("builder.calc.minus"), disabled: numbers.length < 2 && calc?.op !== "minus" },
          ]}
          onChange={(next) => {
            if (next === "write") return onChange(without(field.validation, "calc"));
            set(next === "sum" ? { op: "sum", field: "", column: "" } : { op: "minus", left: "", right: "" });
          }}
        />
        {calc?.op === "sum" && (
          <Pick
            label={t("builder.calc.column")}
            value={calc.field ? JSON.stringify([calc.field, calc.column]) : ""}
            options={columns}
            onChange={(value) => {
              const [id, column] = value ? JSON.parse(value) : ["", ""];
              set({ op: "sum", field: id, column });
            }}
          />
        )}
        {calc?.op === "minus" && (
          <>
            <Pick label={t("builder.calc.left")} value={calc.left} options={numbers} onChange={(left) => set({ ...calc, left })} />
            <b aria-hidden="true">−</b>
            <Pick label={t("builder.calc.right")} value={calc.right} options={numbers} onChange={(right) => set({ ...calc, right })} />
          </>
        )}
      </Row>
    </div>
  );
};

/** 템플릿 글이 표 하나일 때만 보인다 */
export const TableSettings = ({ field, onChange }: Props) => {
  const { t } = useTranslation("forms");
  const columns = columnsOf(field);
  const isOn = isTableField(field);
  if (!columns.length) return null;
  const table = field.validation?.table || {};
  const product: TProduct | null = table.product ?? null;
  const options = columns.map((column) => ({ value: column, label: column }));
  const setTable = (next: object) => onChange({ ...field.validation, table: next });
  const pick = (key: keyof TProduct, sign = "") => (
    <>
      <Pick label={t(`builder.table.${key}`)} value={product?.[key] ?? ""} options={options} onChange={(value) => setTable({ product: { left: "", right: "", target: "", ...product, [key]: value } })} />
      {sign && <b aria-hidden="true">{sign}</b>}
    </>
  );
  return (
    <div className={style.rows}>
      <Row label={t("builder.table.only")}>
        <ToggleSwitch ariaLabel={t("builder.table.only")} checked={isOn} onChange={(on: boolean) => (on ? setTable({}) : onChange(without(field.validation, "table")))} />
      </Row>
      {isOn && columns.length > 2 && (
        <Row label={t("builder.table.product")}>
          <ToggleSwitch ariaLabel={t("builder.table.product")} checked={!!product} onChange={(on: boolean) => setTable(on ? { product: guessProduct(columns) } : {})} />
          {product && (
            <>
              {pick("left", "×")}
              {pick("right", "=")}
              {pick("target")}
            </>
          )}
        </Row>
      )}
    </div>
  );
};

const NAMES = { left: /수량|개수|인원|횟수|시간|qty|quantity|hours/i, right: /단가|가격|unit|price|rate/i, target: /금액|합계|amount|total/i };
/** 칸 이름을 보고 먼저 채운다 */
const guessProduct = (columns: string[]): TProduct => {
  const find = (pattern: RegExp) => columns.find((column) => pattern.test(column)) ?? "";
  return { left: find(NAMES.left), right: find(NAMES.right), target: find(NAMES.target) };
};

