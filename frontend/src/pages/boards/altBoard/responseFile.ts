/**
 * 응답을 파일로 내보내고 다시 읽는다(#2386). 학원마다 데이터베이스가 달라 Altsis 안에서는 다른 학원의 응답을
 * 불러올 수 없으므로, 다른 학원으로 옮길 때는 파일을 거친다. 읽은 파일은 importResponse.ts의 같은 규칙으로 칸을 맞춘다.
 *
 * 파일에는 불러올 수 있는 칸의 이름·종류·값만 담는다. 누가 냈는지, 결재·평가·서명·파일 칸은 담지 않는다.
 * 읽을 때는 남이 만든 파일일 수 있으므로 모양을 모두 확인하고, 확인하지 못한 것은 버린다.
 */
import i18n from "i18n";
import { ImportField, isImportable } from "./importResponse";

export const RESPONSE_FILE_KIND = "altsis-response";
export const RESPONSE_FILE_VERSION = 1;
export const RESPONSE_FILE_EXTENSION = ".altsis.json";
/** 읽을 파일 크기 상한(이미지가 본문에 그대로 박힌 옛 기안문을 감안한 값) */
export const RESPONSE_FILE_MAX_BYTES = 10 * 1024 * 1024;
const MAX_FIELDS = 500;

export type TResponseFile = {
  kind: typeof RESPONSE_FILE_KIND;
  version: number;
  formTitle: string;
  fields: ImportField[];
  data: Record<string, unknown>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** 내보낼 파일 내용. 불러올 수 없는 칸과 그 값은 뺀다. */
export const buildResponseFile = (args: {
  formTitle: string;
  fields: ImportField[];
  data: Record<string, unknown> | null | undefined;
}): TResponseFile => {
  const data = args.data || {};
  const fields = args.fields.filter(isImportable).map((field) => ({
    _id: String(field._id),
    type: field.type,
    label: String(field.label ?? ""),
    permission: field.permission,
    ...(Array.isArray(field.options) ? { options: field.options } : {}),
    ...(typeof field.content === "string" && field.content
      ? { content: field.content }
      : {}),
  })) as ImportField[];
  return {
    kind: RESPONSE_FILE_KIND,
    version: RESPONSE_FILE_VERSION,
    formTitle: args.formTitle,
    fields,
    data: Object.fromEntries(
      fields
        .filter((field) => data[field._id] !== undefined)
        .map((field) => [field._id, data[field._id]]),
    ),
  };
};

/** 파일 이름: 양식 제목에서 파일 이름에 쓸 수 없는 글자를 뺀다. */
const UNSAFE_NAME_CHARS = '\\/:*?"<>|';

export const responseFileName = (formTitle: string): string => {
  const base = Array.from(formTitle)
    .map((char) =>
      char.charCodeAt(0) < 32 || UNSAFE_NAME_CHARS.includes(char) ? " " : char,
    )
    .join("")
    .trim();
  return `${base || i18n.t("forms:misc.responseFileBase")}${RESPONSE_FILE_EXTENSION}`;
};

const parseField = (value: unknown): ImportField | null => {
  if (!isRecord(value)) return null;
  const { _id, type, label, options, content } = value;
  if (typeof _id !== "string" || !_id) return null;
  if (typeof type !== "string" || !type) return null;
  if (typeof label !== "string") return null;
  return {
    _id,
    type,
    label,
    // 파일이 뭐라고 적었든 응답자 칸으로만 읽는다(관리자 칸은 내보내지 않는다).
    permission: "respondent",
    ...(Array.isArray(options)
      ? { options: options.filter((o) => typeof o === "string") }
      : {}),
    ...(typeof content === "string" ? { content } : {}),
  } as ImportField;
};

/**
 * 파일 글을 읽는다. Altsis 응답 파일이 아니거나 모양이 맞지 않으면 null.
 * 칸 목록에 없는 값은 버린다.
 */
export const parseResponseFile = (text: string): TResponseFile | null => {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(raw) || raw.kind !== RESPONSE_FILE_KIND) return null;
  if (raw.version !== RESPONSE_FILE_VERSION) return null;
  if (!Array.isArray(raw.fields) || raw.fields.length > MAX_FIELDS) return null;
  if (!isRecord(raw.data)) return null;

  const fields: ImportField[] = [];
  const seen = new Set<string>();
  for (const entry of raw.fields) {
    const field = parseField(entry);
    if (!field || seen.has(field._id)) return null;
    seen.add(field._id);
    fields.push(field);
  }
  const source = raw.data;
  return {
    kind: RESPONSE_FILE_KIND,
    version: RESPONSE_FILE_VERSION,
    formTitle: typeof raw.formTitle === "string" ? raw.formTitle : "",
    fields,
    data: Object.fromEntries(
      fields
        .filter((field) =>
          Object.prototype.hasOwnProperty.call(source, field._id),
        )
        .map((field) => [field._id, source[field._id]]),
    ),
  };
};
