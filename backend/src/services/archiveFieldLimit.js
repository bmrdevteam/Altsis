/**
 * 기록 글 칸의 최대 바이트(양식 칸의 maxBytes). 화면·엑셀·Alter의 저장이 모두 여기서 걸린다.
 *
 * 세는 법은 화면(frontend utils/byteLength.ts)과 같은 UTF-8이고, 나이스와도 같다(한글 3, 영문·숫자·줄바꿈 1).
 * 한도를 나중에 정하면 이미 넘게 적힌 글이 있을 수 있다. 그 글은 그대로 두고, 고쳐 보낸 글만 본다.
 */

/** 400: 고친 글이 칸의 최대 바이트를 넘음. 응답에 field·maxBytes·bytes가 있다 */
export const ARCHIVE_TEXT_TOO_LONG = "ARCHIVE_TEXT_TOO_LONG";

export const utf8Bytes = (text) => (text == null ? 0 : Buffer.byteLength(String(text), "utf8"));

/** 이 칸의 최대 바이트. 정하지 않았거나 글 칸이 아니면 null */
export const maxBytesOf = (field) => {
  const max = Number(field?.maxBytes);
  return (field?.type ?? "input") === "input" && Number.isInteger(max) && max > 0 ? max : null;
};

/** 양식 저장 요청의 maxBytes가 비었거나 1 이상의 정수인지 */
export const isMaxBytes = (value) => value === undefined || value === null || (Number.isInteger(value) && value > 0);

const rowsOf = (value) => (Array.isArray(value) ? value : [value]).filter((row) => row && typeof row === "object");

/**
 * 저장하려는 글 가운데 한도를 넘은 첫 칸(없으면 null).
 * @param {{ fields?: object[] }} item 기록 양식 항목
 * @param {unknown} current 지금 저장된 항목 값
 * @param {{ changes?: object, data?: unknown }} sent 바뀐 것(services/archiveMerge.js) 또는 항목 전체(옛 탭)
 * @returns {{ field: string, maxBytes: number, bytes: number } | null}
 */
export const overLimitCell = (item, current, { changes, data }) => {
  const limits = (item?.fields ?? []).map((field) => [field.label, maxBytesOf(field)]).filter(([, max]) => max);
  if (!limits.length) return null;
  const sent = changes ? [...(changes.edited ?? []), ...(changes.added ?? [])].map((one) => one.values) : rowsOf(data);
  for (const [field, maxBytes] of limits) {
    // 옛 탭은 고치지 않은 줄도 함께 보낸다. 이미 저장돼 있던 글은 다시 와도 막지 않는다.
    const stored = new Set(changes ? [] : rowsOf(current).map((row) => String(row[field] ?? "")));
    for (const row of sent) {
      const bytes = utf8Bytes(row?.[field]);
      if (bytes > maxBytes && !stored.has(String(row[field]))) return { field, maxBytes, bytes };
    }
  }
  return null;
};
