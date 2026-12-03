/**
 * 미리보기가 서버와 같이 기록 칸·필드를 거른다.
 * 없는 칸은 거절하고, 없는 필드는 저장하지 않는다고 알려 준다.
 */

export type PreviewField = { key: string; type?: string; required?: boolean };
export type PreviewCollection = { name: string; fields?: PreviewField[] };

export type PreviewIssue = {
  level: "error" | "warning";
  code: "NOT_FOUND" | "VALIDATION" | "FIELD_DROPPED";
  message: string;
};

const RECORD_BYTES = 32 * 1024;

function utf8Bytes(value: string) {
  let bytes = 0;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

export class PreviewRecordError extends Error {
  code: "NOT_FOUND" | "VALIDATION";

  constructor(code: "NOT_FOUND" | "VALIDATION", message: string) {
    super(message);
    this.code = code;
  }
}

export function findPreviewCollection(collections: PreviewCollection[] | undefined, name: string) {
  return (collections || []).find((item) => item.name === name) || null;
}

function invalid(message: string) {
  return new PreviewRecordError("VALIDATION", message);
}

function coerce(field: PreviewField, value: unknown, required: boolean) {
  if (value == null || value === "") {
    if (required) throw invalid(`${field.key} 값이 필요합니다.`);
    return undefined;
  }
  const type = field.type || "string";
  if (type === "string" || type === "file" || type === "relation") {
    if (typeof value !== "string") throw invalid(`${field.key} 값이 올바르지 않습니다.`);
    if (value.length > 4000) throw invalid(`${field.key} 값이 너무 깁니다.`);
    return value;
  }
  if (type === "number") {
    const number = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(number)) throw invalid(`${field.key} 값이 올바르지 않습니다.`);
    return number;
  }
  if (type === "boolean") {
    if (typeof value !== "boolean") throw invalid(`${field.key} 값이 올바르지 않습니다.`);
    return value;
  }
  if (type === "date") {
    const time = new Date(String(value)).getTime();
    if (!Number.isFinite(time)) throw invalid(`${field.key} 값이 올바르지 않습니다.`);
    return new Date(time).toISOString();
  }
  throw invalid(`${field.key} 값이 올바르지 않습니다.`);
}

export function previewRecordData(
  fields: PreviewField[] | undefined,
  input: unknown,
  partial = false
): { data: Record<string, unknown>; dropped: string[] } {
  const source = input && typeof input === "object" && !Array.isArray(input)
    ? input as Record<string, unknown>
    : {};
  const known = new Map((fields || []).map((field) => [field.key, field]));
  const data: Record<string, unknown> = {};
  const dropped: string[] = [];
  for (const key of Object.keys(source)) {
    const field = known.get(key);
    if (!field) {
      dropped.push(key);
      continue;
    }
    const value = coerce(field, source[key], partial ? false : !!field.required);
    if (value !== undefined) data[key] = value;
  }
  if (!partial) {
    for (const field of fields || []) {
      if (field.required && !(field.key in data)) throw invalid(`${field.key} 값이 필요합니다.`);
    }
  }
  const bytes = utf8Bytes(JSON.stringify(data));
  if (bytes > RECORD_BYTES) throw invalid("기록이 너무 큽니다.");
  return { data, dropped };
}

export function droppedFieldIssue(dropped: string[]): PreviewIssue | null {
  if (!dropped.length) return null;
  return {
    level: "warning",
    code: "FIELD_DROPPED",
    message: `저장되지 않는 필드: ${dropped.join(", ")}. 적지 않은 필드는 저장되지 않습니다.`,
  };
}

export function missingCollectionIssue(name: string): PreviewIssue {
  return {
    level: "error",
    code: "NOT_FOUND",
    message: `기록 칸 "${name}"이 없습니다. 선언하지 않으면 저장되지 않습니다.`,
  };
}
