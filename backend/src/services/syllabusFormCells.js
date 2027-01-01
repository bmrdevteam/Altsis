/**
 * 강의계획서 양식의 「쓰는 칸」 견주기.
 * 계획서 내용은 셀 id(예전 자료는 셀 이름)에 저장되므로, 새 양식이 지금 쓰는 칸을 모두 가지고 있으면
 * 이미 쓴 계획서를 건드리지 않고 학기 양식을 바꿀 수 있다. 칸이 하나라도 빠지면 쓴 내용이 화면에서 사라진다.
 */
import { isDeepStrictEqual } from "node:util";

/** 사람이 값을 넣는 셀 타입 */
const ENTRY_TYPES = new Set(["input", "select", "checkbox", "file"]);

const tablesOf = (data) =>
  (Array.isArray(data) ? data : [])
    .filter((block) => block?.type === "table" && Array.isArray(block.data?.table))
    .map((block) => block.data.table.filter(Array.isArray));

const plainText = (cell) =>
  String(cell?.data?.text ?? "")
    .replace(/<[^<>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** 칸 이름: 표시 이름, 없으면 같은 행 왼쪽 제목 칸의 글 */
const nameOf = (row, col) => {
  const own = String(row[col].name || "").trim();
  if (own) return own;
  for (let left = col - 1; left >= 0; left -= 1) {
    const text = !row[left]?.type || row[left].type === "paragraph" ? plainText(row[left]) : "";
    if (text) return text;
  }
  return "";
};

/**
 * 양식에서 사람이 값을 넣는 칸들
 * @param {Object[]} data - 양식 본문(form.data)
 * @returns {{ cell: Object, label: string }[]}
 */
export const entryCells = (data) =>
  tablesOf(data).flatMap((table) =>
    table.flatMap((row) =>
      row.flatMap((cell, col) => (ENTRY_TYPES.has(cell?.type) ? [{ cell, label: nameOf(row, col) }] : []))
    )
  );

const optionValues = (cell) => (Array.isArray(cell.options) ? cell.options : []).map((option) => String(option?.value ?? ""));

/** 지금 칸에 쓴 값을 새 칸이 그대로 읽고 보일 수 있는지 */
const readsSameValue = (current, next, writtenKeys) => {
  if (!next || next.type !== current.type) return false;
  // 예전 자료는 셀 이름에 값이 있다. 그런 칸은 이름도 그대로여야 읽힌다.
  if (current.name && current.name !== next.name && writtenKeys.has(current.name)) return false;
  if (current.type !== "select") return true;
  const values = new Set(optionValues(next));
  return optionValues(current).every((value) => values.has(value));
};

/**
 * 이미 쓴 계획서가 있는 학기의 양식을 새 양식으로 바꿔도 되는지 견준다.
 * @param {Object[]} currentData - 지금 학기 양식의 본문
 * @param {Object[]} nextData - 새 양식의 본문
 * @param {Object[]} infos - 이미 쓴 계획서들의 info
 * @returns {{ safe: boolean, changed: boolean, added: string[] }}
 *   safe는 쓴 내용이 모두 남는지, added는 새로 생기는 칸의 이름
 */
export const compareSyllabusForms = (currentData, nextData, infos) => {
  const writtenKeys = new Set(infos.flatMap((info) => Object.keys(info || {})));
  const current = entryCells(currentData);
  const next = entryCells(nextData);
  // 값을 읽는 열쇠: 셀 id, id가 없는 옛 칸은 이름
  const keyOf = ({ cell }) => (cell.id ? `id:${cell.id}` : `name:${cell.name ?? ""}`);
  const nextByKey = new Map(next.map((entry) => [keyOf(entry), entry.cell]));
  const currentKeys = new Set(current.map(keyOf));

  // 지금 양식에 없는 열쇠로 쓴 값은 지금도 보이지 않으므로 견주지 않는다.
  const safe = current.every((entry) => readsSameValue(entry.cell, nextByKey.get(keyOf(entry)), writtenKeys));
  return {
    safe,
    changed: !isDeepStrictEqual(currentData, nextData),
    added: next.filter((entry) => !currentKeys.has(keyOf(entry))).map(({ label }) => label),
  };
};
