/**
 * 다른 양식에 낸 내 응답(또는 다른 학원에서 내보낸 응답 파일)을 지금 쓰는 응답으로 불러온다(#2386). 같은 양식 안의 「재사용」을 양식 밖으로 넓힌 것이다.
 * 화면 없이 시험할 수 있게 칸 맞추기 규칙만 순수 함수로 둔다.
 *
 * 규칙
 *  - 칸은 이름과 종류가 모두 같을 때만 잇는다. 같은 이름·종류가 여러 개면 위에서부터 차례로 잇는다.
 *  - 지금 응답에서 이미 답한 칸은 바로 덮지 않는다. 빈 칸에 넣을 값(data)과 이미 답한 칸에 넣을 값(conflicts)을
 *    따로 돌려준다. 화면은 반영하기 전에 무엇이 들어가고 무엇이 바뀌는지 보여 주고(importPreviewLines),
 *    바꿀지는 사용자가 정한다. 값이 이미 같으면 어느 쪽에도 넣지 않는다.
 *  - 불러올 응답에서 답하지 않은 칸은 불러오지 않는다.
 *  - 고르는 칸은 지금 양식에 있는 선택지만 불러온다.
 *  - 불러오지 않는 칸: 결재선·회람·사람 지정(양식마다 정해진 것), 서명·그림·AI 대화(문서마다 새로 하는 것),
 *    파일(두 응답이 같은 파일을 가리키게 된다), 안내 글, 관리자 칸.
 */
import { TAltFormField } from "types/altForm";
import { formatReadableValue } from "./formFieldDisplay";
import { isFieldAnswered } from "./formFieldAnswered";

const NOT_IMPORTED_TYPES = new Set<string>([
  "approval",
  "circulation",
  "userSelect",
  "signature",
  "drawing",
  "aiChat",
  "file",
  "content",
]);

export type ImportField = Pick<
  TAltFormField,
  "_id" | "type" | "label" | "permission" | "options" | "content"
>;

export const isImportable = (field: ImportField): boolean =>
  !NOT_IMPORTED_TYPES.has(field.type) && field.permission !== "owner";

const matchKey = (field: ImportField): string =>
  `${field.type}\u0000${String(field.label ?? "").trim()}`;

/** 지금 양식의 선택지에 있는 값만 남긴다. 선택지가 없는 칸은 그대로 둔다. */
const fitToOptions = (field: ImportField, value: unknown): unknown => {
  const options = field.options;
  if (!Array.isArray(options) || options.length === 0) return value;
  if (Array.isArray(value)) {
    return value.filter((entry) => options.includes(entry as string));
  }
  if (typeof value === "string") {
    return options.includes(value) ? value : undefined;
  }
  return value;
};

const clone = <T>(value: T): T =>
  value !== null && typeof value === "object"
    ? (JSON.parse(JSON.stringify(value)) as T)
    : value;

const sameValue = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export type TImportResult = {
  /** 지금 양식의 빈 칸 id → 넣을 값 */
  data: Record<string, unknown>;
  /** 이미 답한 칸 id → 넣을 값(덮어쓸 때만 쓴다) */
  conflicts: Record<string, unknown>;
  /** 이름·종류가 맞아 이어진 칸 수(값이 있든 없든). 0이면 두 양식에 같은 칸이 없다. */
  matched: number;
};

/**
 * 불러올 응답에서 지금 응답에 넣을 값을 고른다.
 */
export const mapImportedResponse = (args: {
  sourceFields: ImportField[];
  sourceData: Record<string, unknown> | null | undefined;
  targetFields: ImportField[];
  currentData: Record<string, unknown> | null | undefined;
}): TImportResult => {
  const sourceData = args.sourceData || {};
  const currentData = args.currentData || {};

  const waiting = new Map<string, ImportField[]>();
  for (const field of args.sourceFields) {
    if (!isImportable(field)) continue;
    const key = matchKey(field);
    waiting.set(key, [...(waiting.get(key) || []), field]);
  }

  const data: Record<string, unknown> = {};
  const conflicts: Record<string, unknown> = {};
  let matched = 0;
  for (const target of args.targetFields) {
    if (!isImportable(target)) continue;
    // 이름·종류가 같은 칸은 자리를 지켜 잇는다(먼저 답한 칸 때문에 뒤 칸이 한 칸씩 밀리지 않게).
    const source = waiting.get(matchKey(target))?.shift();
    if (!source) continue;
    matched += 1;
    const raw = sourceData[source._id];
    if (!isFieldAnswered(source as TAltFormField, raw)) continue;
    const value = fitToOptions(target, clone(raw));
    if (!isFieldAnswered(target as TAltFormField, value)) continue;
    const current = currentData[target._id];
    if (!isFieldAnswered(target as TAltFormField, current)) {
      data[target._id] = value;
    } else if (!sameValue(current, value)) {
      conflicts[target._id] = value;
    }
  }
  return { data, conflicts, matched };
};

/** 반영하기 전에 보여 줄 한 줄: 어느 칸에 무엇이 들어가는지. */
export type TImportLine = {
  fieldId: string;
  label: string;
  /** 넣을 값을 읽을 수 있는 글로(태그·그림 데이터는 뺀다) */
  text: string;
  /** 이미 쓴 칸이라 바꾸게 되는 줄 */
  replaces: boolean;
};

const DATA_URI = /data:[^\s)"']*;base64,[A-Za-z0-9+/=]+/g;
const HTML_TAG = /<[^>]*>/g;

const previewText = (value: unknown): string =>
  formatReadableValue(value)
    .replace(DATA_URI, " ")
    .replace(HTML_TAG, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** 불러오면 채워질 칸을 지금 양식의 칸 순서대로. */
export const importPreviewLines = (
  result: TImportResult,
  targetFields: ImportField[],
): TImportLine[] =>
  targetFields.flatMap((field) => {
    const replaces = field._id in result.conflicts;
    if (!replaces && !(field._id in result.data)) return [];
    const value = replaces
      ? result.conflicts[field._id]
      : result.data[field._id];
    return [
      {
        fieldId: field._id,
        label: String(field.label ?? "").trim(),
        text: previewText(value),
        replaces,
      },
    ];
  });

/** 반영할 값. replace가 아니면 빈 칸만 채운다. */
export const importedValues = (
  result: TImportResult,
  replace: boolean,
): Record<string, unknown> => ({
  ...result.data,
  ...(replace ? result.conflicts : {}),
});
