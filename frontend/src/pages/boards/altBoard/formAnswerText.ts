/** 답 하나를 사람이 읽는 한 줄로. 결재 창과 출력 문서가 함께 쓴다. 비었으면 "" */
import i18n from "i18n";
import type { TAltFormField } from "types/altForm";
import { dayKeyBriefLabel, dayKeyLabel, isDayKey } from "./formDates";
import { fileAnswerLabel } from "./formDocLink";
import { formatReadableValue } from "./formFieldDisplay";
import { formatSpecialAnswer } from "./formSpecialAnswer";

export const formAnswerText = (value: any, field?: Pick<TAltFormField, "type"> | { type: string }): string => {
  if (value === null || value === undefined || value === "") return "";
  const type = field?.type;
  if (type === "date" && isDayKey(value)) return dayKeyLabel(value);
  if (type === "multiDate" && Array.isArray(value)) return value.map((v: string) => (isDayKey(v) ? dayKeyBriefLabel(v) : v)).join(", ");
  if (type === "link" && typeof value === "object" && value?.url) return value.title || value.ogTitle || value.url;
  const special = formatSpecialAnswer(type, value);
  if (special !== null) return special;
  if (type === "file" && Array.isArray(value)) return value.map((item) => fileAnswerLabel(item)).filter(Boolean).join(", ");
  if (type === "rating") return value ? "★".repeat(Number(value)) : "";
  if (typeof value === "boolean") return i18n.t(value ? "forms:approvalView.yes" : "forms:approvalView.no");
  if (typeof value === "object") return formatReadableValue(value);
  return String(value);
};
