/**
 * 출력 양식의 자리에 답을 넣어 보기용 글을 만든다. 저장된 글과 응답은 바꾸지 않는다.
 * 답은 남이 쓴 글이라 마크다운·HTML로 읽히지 않게 엔티티로 바꿔 넣는다. 서식이 있는 「응답 문서」만 서식째 넣되, 결재란을 흉내 내지 못하게 표식을 지운다.
 */
import { formatDateWith, formatLongDate } from "i18n/format";
import type { TAltFormField } from "types/altForm";
import { getApprovalLineSteps, normalizeApprovalValue } from "utils/approvalLine";
import { shownStepLabel } from "utils/approvalStepLabel";
import { formAnswerText } from "pages/boards/altBoard/formAnswerText";
import { dayKeyLabel, isDayKey } from "pages/boards/altBoard/formDates";
import { isFormImageAnswer } from "pages/boards/altBoard/formSpecialAnswer";
import { APPROVAL_HTML, MARK_HTML, readMark, TOutputMark } from "./marks";
import { columnSum, koreanNumber, numberIn } from "./tables";

export type TOutputField = { _id: string; label: string; type: string } & Partial<Pick<TAltFormField, "options" | "content" | "approvalLine" | "permission">>;
export type TOutputAnswers = {
  fields: TOutputField[];
  data: Record<string, any>;
  schoolName?: string;
  submitter?: string;
  submittedAt?: string | Date | null;
  /** 서명·그림 답의 볼 수 있는 주소(문항 id → 주소) */
  images?: Record<string, string>;
};
export type TApprovalMark = { label: string; name: string; status: "waiting" | "pending" | "approved" | "rejected"; date: string };

const plain = (text: string) =>
  text.replace(/[^\p{L}\p{N}\s]/gu, (letter) => `&#${letter.codePointAt(0)};`).replace(/\r?\n/g, "<br>");

/** 다섯 자리부터 쉼표를 찍는다. 연도와 학년은 그대로 두고 금액은 읽기 쉽게 */
const GROUPED = 10000;
export const answerText = (field: TOutputField, value: any): string => {
  if (value === null || value === undefined) return "";
  if (field.type === "userSelect" || field.type === "circulation") {
    return (Array.isArray(value) ? value : [value]).map((person) => person?.userName || "").filter(Boolean).join(", ");
  }
  if (field.type === "number" && value !== "" && Number.isFinite(Number(value)) && Math.abs(Number(value)) >= GROUPED) return Number(value).toLocaleString("en-US");
  // 서류의 날짜에는 연도가 있어야 한다
  if (field.type === "multiDate" && Array.isArray(value) && isDayKey(value[0])) return [dayKeyLabel(value[0]), formAnswerText(value.slice(1), field)].filter(Boolean).join(", ");
  if (field.type === "docResponse") return String(value).replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ").trim();
  // 미리 보기의 서명은 글이다
  return typeof value === "string" && field.type === "signature" ? value : formAnswerText(value, field);
};

const boxes = (field: TOutputField, value: any): string => {
  const picked = new Set((Array.isArray(value) ? value : [value]).map((one) => String(one ?? "")));
  return (field.options || []).map((option) => `${picked.has(option) ? "☑\uFE0E" : "☐"} ${option}`).join("   ");
};

const stampDate = (at?: string) => (at && !Number.isNaN(Date.parse(at)) ? formatDateWith(at, { month: "numeric", day: "numeric" }) : "");

/** 결재란에 그릴 단계. 아직 내지 않은 응답은 고른 사람만 보인다 */
export const approvalMarks = (field: TOutputField, value: any): TApprovalMark[] => {
  const line = normalizeApprovalValue(value, field as TAltFormField);
  const steps = line?.steps?.length ? line.steps : getApprovalLineSteps(field as TAltFormField);
  return steps.map((step: any) => ({
    label: shownStepLabel(step.label) || "",
    name: step.approver?.userName || "",
    status: step.status || "waiting",
    date: stampDate(step.actedAt),
  }));
};

const withoutMarks = (markdown: string) => markdown.replace(/data-output/gi, "data-x").replace(/<!--/g, "&lt;!--");

/** 문단에 홀로 놓인 자리인가. 그런 「응답 문서」는 서식째 들어간다 */
const LONE_MARK = /^[ \t]*(?:<p[^>]*>)?[ \t]*<span data-output="field:([^":]+)"[^>]*>[^<]*<\/span>[ \t]*(?:<\/p>)?[ \t]*$/gm;

export const fillOutput = (content: string, answers: TOutputAnswers): string => {
  const byId = new Map(answers.fields.map((field) => [String(field._id), field]));
  const valueOf = (mark: TOutputMark): string => {
    if (!("fieldId" in mark)) {
      if (mark.kind === "school") return plain(answers.schoolName || "");
      if (mark.kind === "submitter") return plain(answers.submitter || "");
      return plain(formatLongDate(answers.submittedAt ? new Date(answers.submittedAt) : new Date(), "ymd"));
    }
    const field = byId.get(mark.fieldId);
    if (!field) return "";
    const value = answers.data?.[mark.fieldId];
    if (mark.kind === "boxes") return plain(boxes(field, value));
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
    return plain(answerText(field, value));
  };
  return content
    .replace(APPROVAL_HTML, (_all, id) => {
      const field = byId.get(id);
      return field ? `<div data-output-approval="${id}" data-line="${encodeURIComponent(JSON.stringify(approvalMarks(field, answers.data?.[id])))}"></div>` : "";
    })
    .replace(LONE_MARK, (all, id) => {
      const field = byId.get(id);
      if (field?.type === "content") return `\n${withoutMarks(field.content || "")}\n`;
      return field?.type === "docResponse" ? `\n${withoutMarks(String(answers.data?.[id] ?? ""))}\n` : all;
    })
    .replace(MARK_HTML, (all, key) => {
      if (key.startsWith("image:")) return all;
      const mark = readMark(key);
      return mark ? valueOf(mark) : "";
    });
};
