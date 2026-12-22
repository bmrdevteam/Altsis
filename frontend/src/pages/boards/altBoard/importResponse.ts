/**
 * 다른 양식에 낸 내 응답(또는 다른 학원에서 내보낸 응답 파일)을 지금 쓰는 응답으로 불러온다(#2386). 같은 양식 안의 「재사용」을 양식 밖으로 넓힌 것이다.
 * 화면 없이 시험할 수 있게 칸 맞추기 규칙만 순수 함수로 둔다.
 *
 * 규칙
 *  - 칸은 이름과 종류가 모두 같을 때만 잇는다. 같은 이름·종류가 여러 개면 위에서부터 차례로 잇는다.
 *  - 지금 응답에서 이미 답한 칸은 건드리지 않는다(빈 칸만 채운다).
 *  - 불러올 응답에서 답하지 않은 칸은 불러오지 않는다.
 *  - 고르는 칸은 지금 양식에 있는 선택지만 불러온다.
 *  - 불러오지 않는 칸: 결재선·회람·사람 지정(양식마다 정해진 것), 서명·그림·AI 대화(문서마다 새로 하는 것),
 *    파일(두 응답이 같은 파일을 가리키게 된다), 안내 글, 관리자 칸.
 */
import { TAltFormField } from "types/altForm";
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

/**
 * 불러올 응답에서 지금 응답의 빈 칸에 넣을 값을 고른다.
 * @returns data는 지금 양식의 칸 id → 넣을 값. 넣을 것이 없으면 빈 객체.
 */
export const mapImportedResponse = (args: {
  sourceFields: ImportField[];
  sourceData: Record<string, unknown> | null | undefined;
  targetFields: ImportField[];
  currentData: Record<string, unknown> | null | undefined;
}): { data: Record<string, unknown> } => {
  const sourceData = args.sourceData || {};
  const currentData = args.currentData || {};

  const waiting = new Map<string, ImportField[]>();
  for (const field of args.sourceFields) {
    if (!isImportable(field)) continue;
    const key = matchKey(field);
    waiting.set(key, [...(waiting.get(key) || []), field]);
  }

  const data: Record<string, unknown> = {};
  for (const target of args.targetFields) {
    if (!isImportable(target)) continue;
    // 이름·종류가 같은 칸은 자리를 지켜 잇는다(먼저 답한 칸 때문에 뒤 칸이 한 칸씩 밀리지 않게).
    const source = waiting.get(matchKey(target))?.shift();
    if (!source) continue;
    if (isFieldAnswered(target as TAltFormField, currentData[target._id])) {
      continue;
    }
    const raw = sourceData[source._id];
    if (!isFieldAnswered(source as TAltFormField, raw)) continue;
    const value = fitToOptions(target, clone(raw));
    if (!isFieldAnswered(target as TAltFormField, value)) continue;
    data[target._id] = value;
  }
  return { data };
};
