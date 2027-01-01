/** 문서에 쓴 `{{결재.교장}}`을 목록에서 넣은 자리와 같은 표식으로 바꾼다. 편집기에서 쓰는 순간에도, 그냥 글로 남은 것을 채울 때에도 쓴다. */
import i18n from "i18n";
import { SUPPORTED_LOCALES } from "i18n/locale";
import { splitMergeName } from "utils/mergeValue";
import type { TAltFormField } from "types/altForm";
import { getApprovalLineSteps } from "utils/approvalLine";
import { outputLocale } from "./locale";
import { AUTO_KINDS, markHtml, TAutoKind, TOutputMark } from "./marks";

type TNamed = { _id: string; label: string };
const BOXES_PIPES = ["보기", "options"];
/** 문서 탭의 메일 머지가 쓰는 이름(backend/src/utils/mergeEngine.js) */
const SYSTEM: Record<string, TAutoKind> = { _respondentName: "submitter", _submittedAt: "submittedAt" };

const autoKind = (name: string): TAutoKind | undefined =>
  SYSTEM[name] ?? AUTO_KINDS.find((kind) => SUPPORTED_LOCALES.some((locale) => i18n.getFixedT(locale, "forms")(`output.${kind}`) === name));

/** 중괄호 안의 글이 가리키는 자리. 아는 이름이 아니면 null */
export const markOfMerge = (text: string, fields: TNamed[]): TOutputMark | null => {
  const [name, ...pipes] = text.replace(/\\([_|*.\\])/g, "$1").split("|").map((one) => one.trim());
  const found = splitMergeName(name, (label) => fields.some((field) => field.label === label));
  if (!found) {
    const kind = autoKind(name);
    if (!kind) return null;
    return pipes.length ? { kind: "merge", fieldId: `@${kind}`, column: ["", ...pipes].join("|") } : { kind };
  }
  const fieldId = String(fields.find((field) => field.label === found.label)!._id);
  if (!found.part && !pipes.length) return { kind: "field", fieldId };
  if (!found.part && pipes.length === 1 && BOXES_PIPES.includes(pipes[0])) return { kind: "boxes", fieldId };
  return { kind: "merge", fieldId, column: [found.part, ...pipes].join("|") };
};

const MERGE = /\{\{([^{}\n]+)\}\}/g;
export const mergesToMarks = (content: string, fields: TNamed[]): string =>
  content.replace(MERGE, (all, text) => {
    const mark = markOfMerge(text, fields);
    return mark ? markHtml(mark, text) : all;
  });

export const isStudentField = (field: TAltFormField) =>
  field.type === "userSelect" && field.validation?.people === "student";

/** 결재에서 꺼낼 수 있는 것: 단계마다 승인한 사람과, 모두 끝난 날 */
export const approvalPartsOf = (field: TAltFormField, locale: string): string[] =>
  Array.from(new Set([...getApprovalLineSteps(field).map(({ label }) => label), locale === "ko" ? "날짜" : "date"]));

/** 문서 탭의 목록에 내보이는 자리 이름. 결재는 단계마다, 사람은 학년·반도 꺼낸다 */
export const mergeTokensOf = (fields: TAltFormField[]): string[] =>
  fields.flatMap((field) => [
    field.label,
    ...(field.type === "approval" ? approvalPartsOf(field, outputLocale(field.label)).map((part) => `${field.label}.${part}`) : []),
    ...(isStudentField(field) ? [`${field.label}.${outputLocale(field.label) === "ko" ? "학년·반" : "grade and class"}`] : []),
  ]);
