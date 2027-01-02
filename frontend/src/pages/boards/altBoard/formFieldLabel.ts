import i18n from "i18n";
import { TAltFormField, TAltFormFieldType } from "types/altForm";

/** 항목 유형의 이름(단답형·객관식…). 화면 언어를 따른다. 모르는 유형은 빈 글. */
export const fieldTypeLabel = (type?: string): string => {
  const key = `forms:fieldType.${type}`;
  return type && i18n.exists(key) ? i18n.t(key as "forms:fieldType.text") : "";
};

/** 캔버스 항목(코드 캔버스만 든 안내 문서)의 기본 이름 */
export const canvasFieldLabel = (): string => i18n.t("forms:builder.canvas");

/** 「입금 계좌」 칸(계좌를 붙인 안내 문서)의 이름 */
export const depositFieldLabel = (): string => i18n.t("forms:deposit.label");

/** base가 이미 쓰였으면 "base 2", "base 3"…으로 비어 있는 이름 */
const nextLabelFrom = (base: string, existingLabels: string[]): string => {
  const used = new Set(existingLabels.map((l) => String(l || "").trim()));
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base} ${n}`)) n += 1;
  return `${base} ${n}`;
};

/** 새 항목의 기본 이름. 만드는 사람의 화면 언어로 붙고, 그 뒤로는 양식에 저장된 글이다. */
export const nextFieldLabel = (
  type: TAltFormFieldType,
  existingLabels: string[]
): string => nextLabelFrom(fieldTypeLabel(type), existingLabels);

/** 종류를 바꿀 때의 이름. 손대지 않은 기본 이름이면 새 종류의 기본 이름으로 따라가고, 직접 쓴 이름은 둔다. */
export const labelAfterTypeChange = (
  field: Pick<TAltFormField, "type" | "label">,
  nextType: TAltFormFieldType,
  otherLabels: string[]
): string => {
  const label = String(field.label || "").trim();
  const untouched = !label || label.replace(/ \d+$/, "") === fieldTypeLabel(field.type);
  return untouched ? nextFieldLabel(nextType, otherLabels) : field.label;
};

export const nextCanvasLabel = (existingLabels: string[]): string =>
  nextLabelFrom(canvasFieldLabel(), existingLabels);

export const nextDepositLabel = (existingLabels: string[]): string =>
  nextLabelFrom(depositFieldLabel(), existingLabels);
