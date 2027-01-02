/**
 * 「출력」의 자리에 답을 넣어 보기용 글을 만든다. 저장된 글과 응답은 바꾸지 않는다.
 * 답은 남이 쓴 글이라 마크다운·HTML로 읽히지 않게 엔티티로 바꿔 넣는다. 서식이 있는 「응답 문서」만 서식째 넣되, 결재란을 흉내 내지 못하게 표식을 지운다.
 */
import { formatDateWith, formatLongDate } from "i18n/format";
import { isFieldVisible } from "pages/boards/altBoard/fieldVisible";
import type { TAltFormField } from "types/altForm";
import { getApprovalLineSteps, normalizeApprovalValue } from "utils/approvalLine";
import { shownStepLabel } from "utils/approvalStepLabel";
import { formAnswerText } from "pages/boards/altBoard/formAnswerText";
import { dayKeyBriefLabel, dayKeyLabel, isDayKey } from "pages/boards/altBoard/formDates";
import { isFormImageAnswer } from "pages/boards/altBoard/formSpecialAnswer";
import { APPROVAL_HTML, MARK_HTML, readMark, TOutputMark } from "./marks";
import { columnSum, koreanNumber, numberIn, tidyAnswerTables } from "./tables";
import { classText, OUTPUT_INTL, outputLocale, TOutputLocale, outputWord } from "./locale";
import type { TSubmitterClass } from "./locale";
import { mergesToMarks } from "./merge";
import { dropUnanswered } from "./unanswered";
import { screenDateOnlyKey, screenParts } from "i18n/schoolTime";
import { isDatePart, partOf, sharedPipe } from "utils/mergeValue";

export type TOutputField = { _id: string; label: string; type: string } & Partial<Pick<TAltFormField, "options" | "validation" | "content" | "approvalLine" | "permission" | "displayCondition">>;
export type TOutputAnswers = {
  fields: TOutputField[];
  data: Record<string, any>;
  schoolName?: string;
  submitter?: string;
  /** 낼 때의 학년과 반 */
  submitterClass?: TSubmitterClass | null;
  submittedAt?: string | Date | null;
  /** 서명·그림 답의 볼 수 있는 주소(문항 id → 주소) */
  images?: Record<string, string>;
};
export type TApprovalMark = { label: string; name: string; status: "waiting" | "pending" | "approved" | "rejected"; date: string };

const plain = (text: string) =>
  text.replace(/[^\p{L}\p{N}\s]/gu, (letter) => `&#${letter.codePointAt(0)};`).replace(/\r?\n/g, "<br>");

/** 다섯 자리부터 쉼표를 찍는다. 연도와 학년은 그대로 두고 금액은 읽기 쉽게. 셈한 값은 늘 찍는다 */
const GROUPED = 10000;
export const answerText = (field: TOutputField, value: any, locale: TOutputLocale = outputLocale("")): string => {
  if (value === null || value === undefined) return "";
  if (field.type === "userSelect" || field.type === "circulation") {
    return (Array.isArray(value) ? value : [value]).map((person) => person?.userName || "").filter(Boolean).join(", ");
  }
  if (field.type === "number" && value !== "" && Number.isFinite(Number(value)) && (field.validation?.calc || Math.abs(Number(value)) >= GROUPED)) return Number(value).toLocaleString("en-US");
  // 서류의 날짜에는 연도가 있어야 한다
  if (field.type === "date" && isDayKey(value)) return dayKeyLabel(value, OUTPUT_INTL[locale]);
  if (field.type === "multiDate" && Array.isArray(value) && isDayKey(value[0])) {
    return value.map((day, at) => (isDayKey(day) ? (at ? dayKeyBriefLabel(day, undefined, OUTPUT_INTL[locale]) : dayKeyLabel(day, OUTPUT_INTL[locale])) : day)).join(", ");
  }
  if (typeof value === "boolean") return outputWord(locale, value ? "yes" : "no");
  if (field.type === "docResponse") return String(value).replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ").trim();
  // 미리 보기의 서명은 글이다
  return typeof value === "string" && field.type === "signature" ? value : formAnswerText(value, field);
};

/** 네모와 그 이름이 줄 끝에서 갈라지지 않게 하는 빈칸 */
const WIDE = "\u00A0";
const boxes = (field: TOutputField, value: any): string => {
  const picked = new Set((Array.isArray(value) ? value : [value]).map((one) => String(one ?? "")));
  return (field.options || []).map((option) => `${picked.has(option) ? "☑\uFE0E" : "☐"}${WIDE}${option}`).join(`${WIDE}${WIDE} `);
};

const stampDate = (at: string | undefined, locale: TOutputLocale) => (at && !Number.isNaN(Date.parse(at)) ? formatDateWith(at, { month: "numeric", day: "numeric" }, OUTPUT_INTL[locale]) : "");

/** 결재란에 그릴 단계. 아직 내지 않은 응답은 고른 사람만 보인다 */
export const approvalMarks = (field: TOutputField, value: any, locale: TOutputLocale = outputLocale("")): TApprovalMark[] => {
  const line = normalizeApprovalValue(value, field as TAltFormField);
  const steps = line?.steps?.length ? line.steps : getApprovalLineSteps(field as TAltFormField);
  return steps.map((step: any) => ({
    label: shownStepLabel(step.label) || "",
    name: step.approver?.userName || "",
    status: step.status || "waiting",
    date: stampDate(step.actedAt, locale),
  }));
};

const isBlankAnswer = (value: any) => value === null || value === undefined || (typeof value === "string" && !value.trim()) || (Array.isArray(value) && value.length === 0);

const withoutMarks = (markdown: string) => markdown.replace(/data-output/gi, "data-x").replace(/<!--/g, "&lt;!--");

/** 문단에 홀로 놓인 자리인가. 그런 「응답 문서」는 서식째 들어간다 */
const LONE_MARK = /^[ \t]*(?:<p[^>]*>)?[ \t]*<span data-output="field:([^":]+)"[^>]*>[^<]*<\/span>[ \t]*(?:<\/p>)?[ \t]*$/gm;

const TWO = (n: number) => String(n).padStart(2, "0");
/** 문서 탭의 `|date:YYYY.MM.DD`와 같은 모양. 모양이 없으면 문서의 긴 날짜 */
const mergeDate = (value: any, shape: string, locale: TOutputLocale): string => {
  const at = new Date(value);
  if (!value) return "";
  if (Number.isNaN(at.getTime())) return String(value);
  if (!shape) return formatLongDate(at, "ymd", OUTPUT_INTL[locale]);
  const [year, month, day] = (isDayKey(value) ? String(value) : screenDateOnlyKey(at)).split("-");
  const { hour, minute, second } = screenParts(at);
  return shape.replace("YYYY", year).replace("YY", year.slice(-2)).replace("MM", month).replace("DD", day).replace("HH", TWO(hour)).replace("mm", TWO(minute)).replace("ss", TWO(second));
};
const mergeNumber = (value: any, shape: string): string => {
  const number = numberIn(String([value].flat()[0] ?? ""));
  if (number === null) return "";
  const places = Number.parseInt(shape, 10);
  return number.toLocaleString("en-US", Number.isNaN(places) ? undefined : { minimumFractionDigits: places, maximumFractionDigits: places });
};
/** 「부분|가공」을 답에서 꺼낸 글 */
const mergedText = (raw: any, rest: string, locale: TOutputLocale, whole: (value: any) => string): string => {
  const [part, ...pipes] = rest.split("|");
  const picked = partOf(raw, part);
  if (!pipes.length) return part && typeof picked === "string" && isDatePart(part) ? mergeDate(picked, "", locale) : [picked].flat().join(", ");
  const made = pipes.reduce((value, pipe) => {
    const [name, ...shape] = pipe.split(":");
    if (name === "date") return mergeDate(value, shape.join(":"), locale);
    if (name === "number") return mergeNumber(value, shape.join(":"));
    return sharedPipe(value, name) ?? value;
  }, picked);
  return typeof made === "object" ? whole(made) : String(made);
};

export const fillOutput = (source: string, answers: TOutputAnswers): string => {
  const template = mergesToMarks(source, answers.fields);
  const byId = new Map(answers.fields.map((field) => [String(field._id), field]));
  const locale = outputLocale(template);
  const isHidden = (id: string) => {
    const field = byId.get(id);
    return !field || !isFieldVisible(field, answers.data || {});
  };
  const merged = (mark: { fieldId: string; column?: string }): string => {
    const rest = mark.column || "";
    if (mark.fieldId === "@submittedAt") return mergedText(answers.submittedAt || new Date().toISOString(), rest, locale, String);
    if (mark.fieldId.startsWith("@")) return valueOf({ kind: mark.fieldId.slice(1) } as TOutputMark);
    const field = byId.get(mark.fieldId);
    if (!field) return "";
    const value = answers.data?.[mark.fieldId];
    return mergedText(field.type === "approval" ? normalizeApprovalValue(value, field as TAltFormField) : value, rest, locale, (one) => answerText(field, one, locale));
  };
  const isUnanswered = (mark: TOutputMark) => {
    if (!("fieldId" in mark)) return mark.kind === "submitterClass" && !classText(answers.submitterClass || {}, locale);
    if (mark.fieldId.startsWith("@")) return false;
    if (isHidden(mark.fieldId)) return true;
    // 결재는 아직 끝나지 않았을 뿐이라 자리를 남긴다
    if (mark.kind === "merge") return !!answers.submittedAt && byId.get(mark.fieldId)!.type !== "approval" && !merged(mark);
    if (mark.kind === "class" && !classText(answers.data?.[mark.fieldId] || {}, locale)) return !!answers.submittedAt;
    // 쓰는 동안에는 아직 비었을 뿐이라 보인다. 고르지 않은 네모는 받는 사람이 표시할 자리다
    return !!answers.submittedAt && mark.kind !== "boxes" && isBlankAnswer(answers.data?.[mark.fieldId]);
  };
  const content = dropUnanswered(template, isUnanswered);
  const valueOf = (mark: TOutputMark): string => {
    if (!("fieldId" in mark)) {
      if (mark.kind === "school") return plain(answers.schoolName || "");
      if (mark.kind === "submitter") return plain(answers.submitter || "");
      if (mark.kind === "submitterClass") return plain(classText(answers.submitterClass || {}, locale));
      return plain(formatLongDate(answers.submittedAt ? new Date(answers.submittedAt) : new Date(), "ymd", OUTPUT_INTL[locale]));
    }
    if (mark.kind === "merge") return mark.fieldId.startsWith("@") && mark.fieldId !== "@submittedAt" ? merged(mark) : plain(merged(mark));
    const field = byId.get(mark.fieldId);
    if (!field) return "";
    const value = answers.data?.[mark.fieldId];
    if (mark.kind === "boxes") return plain(boxes(field, value));
    if (mark.kind === "class") return plain(classText(value || {}, locale));
    if (mark.kind === "sum" || mark.kind === "won") {
      // 열을 적지 않은 「한글 금액」은 숫자 칸의 답을 읽는다
      const sum = mark.column ? columnSum(String(value ?? ""), mark.column) : numberIn(String(value ?? ""));
      if (sum === null) return "";
      return plain(mark.kind === "sum" ? sum.toLocaleString("en-US") : koreanNumber(sum));
    }
    if (isFormImageAnswer(value)) {
      const url = answers.images?.[mark.fieldId];
      return url ? `<span data-output="image:${field.type}" data-src="${encodeURIComponent(url)}"></span>` : "";
    }
    const text = plain(answerText(field, value, locale));
    // 길게 쓰는 칸은 짧게 답해도 서류의 칸처럼 자리를 둔다
    return field.type === "textarea" && mark.kind === "field" ? `<span data-output="long">${text}</span>` : text;
  };
  return content
    .replace(APPROVAL_HTML, (_all, id) => {
      const field = byId.get(id);
      return field ? `<div data-output-approval="${id}" data-line="${encodeURIComponent(JSON.stringify(approvalMarks(field, answers.data?.[id], locale)))}"></div>` : "";
    })
    .replace(LONE_MARK, (all, id) => {
      const field = byId.get(id);
      if (field?.type === "content") return `\n${withoutMarks(field.content || "")}\n`;
      return field?.type === "docResponse" ? `\n${withoutMarks(tidyAnswerTables(String(answers.data?.[id] ?? ""), !!answers.submittedAt))}\n` : all;
    })
    .replace(MARK_HTML, (all, key) => {
      if (key.startsWith("image:")) return all;
      const mark = readMark(key);
      return mark ? valueOf(mark) : "";
    });
};
