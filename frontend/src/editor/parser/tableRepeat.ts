import i18n from "i18n";
import { coveredCells, spanOf } from "../functions/tableGrid";
/**
 * 표 블록의 「반복 시작 행」(#2479). 데이터 연결 창과 문서 그리기가 같은 값을 쓰게 한 곳에서 정한다.
 * 예전에는 값이 없으면 창이 지금 셀의 행을 화면에만 보여 주고, 문서는 숫자 값이 있을 때만 반복해
 * 창에는 「2 - 현재 셀」로 보이는데 문서의 데이터 칸은 비어 있었다.
 * 저장된 값이 숫자(또는 숫자 글)이고 표 안이면 그 행, 없으면 반복 자료(by)를 가리키는 데이터 칸이 처음 나오는 행.
 */
type Repeat = { by?: string; index?: unknown } | undefined;

const pointsTo = (cell: any, by: string) =>
  cell?.type === "data" &&
  Array.isArray(cell.dataText) &&
  cell.dataText.some((t: any) => t && typeof t === "object" && t.tag === "DATA" && String(t.location || "").startsWith(`${by}//`));

export const repeatRowIndex = (repeat: Repeat, table: any[][] | undefined): number | null => {
  const by = String(repeat?.by || "");
  if (!by || !Array.isArray(table)) return null;
  const raw = repeat?.index;
  const saved = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  if (Number.isInteger(saved) && saved >= 0 && saved < table.length) return saved;
  const found = table.findIndex((row) => Array.isArray(row) && row.some((cell) => pointsTo(cell, by)));
  return found >= 0 ? found : null;
};

/**
 * 행을 넣거나(delta 1) 뺀(delta -1) 뒤의 반복 설정(#2495). at은 넣은 자리 또는 뺀 행.
 * 반복 행이 밀리면 함께 옮기고, 반복 행 자체를 빼면 반복을 푼다(by ""). 값을 늘 숫자로 적어 창과 문서가 같게 한다.
 */
export const repeatAfterRowChange = (data: { dataRepeat?: any; table?: any[][] }, at: number, delta: 1 | -1) => {
  const rep = data?.dataRepeat;
  const row = repeatRowIndex(rep, data?.table);
  if (!rep || row == null) return rep;
  if (delta === -1 && row === at) return { ...rep, by: "", index: 0 };
  return { ...rep, index: row >= at ? row + delta : row };
};

/** 반복 행을 지우려 하면 한 번 묻는다. 지워도 되면 true. */
export const confirmRemoveRow = (data: { dataRepeat?: any; table?: any[][] } | undefined, row: number) =>
  repeatRowIndex(data?.dataRepeat, data?.table) !== row ||
  window.confirm(i18n.t("editor:form.confirmRemoveRepeatRow"));

/**
 * 쪽이 넘어갈 때마다 다시 찍을 머리 줄의 수: 반복 행 위가 모두 머리 칸이면 그 줄들.
 * 합쳐서 가려진 칸은 머리 칸이 아니어도 되고, 머리 칸이 반복 행까지 내려오면 나누지 않는다.
 */
export const headRows = (table: any[][], repeatRow: number | null): number => {
  if (!repeatRow) return 0;
  const hidden = coveredCells(table);
  const isHead = table
    .slice(0, repeatRow)
    .every((row, r) => row.every((cell, c) => hidden[r][c] || (cell?.isHeader && r + Math.max(1, spanOf(cell.rowSpan)) <= repeatRow)));
  return isHead ? repeatRow : 0;
};
