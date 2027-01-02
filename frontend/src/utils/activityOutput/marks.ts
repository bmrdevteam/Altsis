/**
 * 「출력」의 자리 표식. 저장 모양은 서버(backend/src/utils/activityOutput.js)와 같다.
 *   <span data-output="종류:문항 id[:표의 열 이름]">보이는 이름</span>
 *   <div data-output-approval="문항 id"></div>
 */
import { attributeText } from "components/markdown/extensions/attributeText";

/** field: 답 · boxes: 보기를 모두 적고 고른 것에 표시 · sum: 표의 열 합계 · won: 합계를 한글 금액으로 · class: 고른 학생의 학년과 반
 * merge: 메일 머지로 꺼낸 값(열 자리에 「부분|가공」을 담는다. utils/mergeValue.ts). 문항이 아닌 자리를 가공할 때는 문항 id 자리에 @종류를 적는다 */
export const FIELD_KINDS = ["field", "boxes", "sum", "won", "class", "merge"] as const;
/** 문항이 아닌 자리 */
export const AUTO_KINDS = ["school", "submitter", "submitterClass", "submittedAt"] as const;
export type TFieldKind = (typeof FIELD_KINDS)[number];
export type TAutoKind = (typeof AUTO_KINDS)[number];
export type TOutputMark = { kind: TFieldKind; fieldId: string; column?: string } | { kind: TAutoKind };

export const markKey = (mark: TOutputMark): string => {
  if (!("fieldId" in mark)) return mark.kind;
  return [mark.kind, mark.fieldId, ...(mark.column ? [encodeURIComponent(mark.column)] : [])].join(":");
};

const decoded = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

export const readMark = (key: string): TOutputMark | null => {
  const [kind, fieldId, column] = String(key || "").split(":");
  if ((AUTO_KINDS as readonly string[]).includes(kind)) return { kind: kind as TAutoKind };
  if (!fieldId || !(FIELD_KINDS as readonly string[]).includes(kind)) return null;
  return { kind: kind as TFieldKind, fieldId, ...(column ? { column: decoded(column) } : {}) };
};

export const markHtml = (mark: TOutputMark, label: string) => `<span data-output="${markKey(mark)}">${attributeText(label)}</span>`;
export const approvalHtml = (fieldId: string) => `<div data-output-approval="${attributeText(fieldId)}"></div>`;

export const MARK_HTML = /<span data-output="([^"]*)"[^>]*>([\s\S]*?)<\/span>/g;
export const APPROVAL_HTML = /<div data-output-approval="([^"]*)"[^>]*>\s*<\/div>/g;

const ONE_FIELD = /^\s*(?:<p>)?<span data-output="field:([^":]+)"[^>]*>[^<]*<\/span>(?:<\/p>)?\s*$/;
/** 「응답 문서」 하나를 그대로 보이는 출력인가(활동지). 쓰는 글이 곧 문서라 옆에 한 번 더 보이지 않고, 빈 채로도 인쇄한다 */
export const isAnswerSheet = (content: string, fields: { _id: string; type: string }[]): boolean => {
  const id = ONE_FIELD.exec(content)?.[1];
  return fields.some((field) => field._id === id && field.type === "docResponse");
};

/** 문서가 가리키는 문항 id */
export const markedFieldIds = (content: string): Set<string> => {
  const ids = new Set<string>();
  for (const [, key] of Array.from(content.matchAll(MARK_HTML))) {
    const mark = readMark(key);
    if (mark && "fieldId" in mark) ids.add(mark.fieldId);
  }
  for (const [, id] of Array.from(content.matchAll(APPROVAL_HTML))) ids.add(id);
  return ids;
};
