import { formatSheetDateText } from "./sheetDateText";
import type { TAltFormField } from "types/altForm";

/** 시트에서 칸을 어떻게 다루는지. locked는 보기만 한다. */
export type TCellKind = "text" | "number" | "date" | "time" | "choice" | "locked";

export type TSheetColumn = {
  /** 항목 id. `_`로 시작하면 응답자·제출일처럼 항목이 아닌 열 */
  key: string;
  label: string;
  kind: TCellKind;
  options?: string[];
  width: number;
};

/** 칸 주소: 화면 순서의 행 번호와 열 번호 */
export type TCellAt = { row: number; col: number };

export type TCellRange = { top: number; left: number; bottom: number; right: number };

/** 글자로 고칠 수 있는 항목. 서버(services/sheetCellSave.js의 CELL_TYPES)와 같아야 한다. */
const KIND_BY_TYPE: Partial<Record<TAltFormField["type"], TCellKind>> = {
  text: "text",
  textarea: "text",
  select: "choice",
  radio: "choice",
  number: "number",
  date: "date",
  time: "time",
};

const WIDTH: Record<TCellKind, number> = {
  text: 180,
  number: 80,
  date: 110,
  time: 80,
  choice: 120,
  locked: 140,
};

/** 항목이 아닌 열 가운데 글이 긴 것: 「이름 (아이디)」, 「2026. 12. 23. (수) 오전 10:30」 */
const LONG_COLUMN: Record<string, number> = { _respondent: 200, _submittedAt: 210 };

/** 한글은 두 자리로 어림해, 열 이름이 잘리지 않을 너비를 낸다 */
const labelWidth = (label: string) =>
  Array.from(label).reduce((sum, ch) => sum + (ch.charCodeAt(0) > 0x2e80 ? 13 : 8), 24);

export const sheetColumn = (
  key: string,
  label: string,
  kind: TCellKind = "locked",
  options?: string[]
): TSheetColumn => ({
  key,
  label,
  kind,
  options,
  width: Math.min(260, Math.max(LONG_COLUMN[key] ?? WIDTH[kind], labelWidth(label))),
});

export const fieldColumn = (field: TAltFormField): TSheetColumn => {
  const kind = KIND_BY_TYPE[field.type] ?? "locked";
  const column = sheetColumn(
    field._id,
    field.label || "",
    kind,
    kind === "choice" ? (field.options || []).map(String) : undefined
  );
  return field.type === "textarea" ? { ...column, width: 260 } : column;
};

/** 저장된 값을 칸에 적을 글자로. 고치는 칸은 꾸미지 않은 원래 값을 보인다. */
export const rawCellText = (value: unknown): string =>
  value === null || value === undefined ? "" : String(value);

export type TParsedCell =
  | { ok: true; value: string | number | null; text: string }
  | { ok: false; reason: "number" | "date" | "time" | "choice" };

/** 칸에 넣은 글자를 저장할 값으로. 엑셀에서 붙여넣은 「1,234」·「2026. 10. 5.」도 받는다. */
export const parseCell = (column: TSheetColumn, input: string): TParsedCell => {
  const text = column.kind === "text" ? input : input.trim();
  if (text === "") return { ok: true, value: null, text: "" };
  if (column.kind === "number") {
    const plain = text.replace(/,/g, "");
    const value = Number(plain);
    return Number.isFinite(value) ? { ok: true, value, text: String(value) } : { ok: false, reason: "number" };
  }
  if (column.kind === "date") {
    const day = formatSheetDateText(text);
    return day ? { ok: true, value: day, text: day } : { ok: false, reason: "date" };
  }
  if (column.kind === "time") {
    const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(text);
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return { ok: false, reason: "time" };
    const clock = `${m[1].padStart(2, "0")}:${m[2]}`;
    return { ok: true, value: clock, text: clock };
  }
  if (column.kind === "choice" && column.options?.length && !column.options.includes(text)) {
    return { ok: false, reason: "choice" };
  }
  return { ok: true, value: text, text };
};

/** 엑셀·구글 시트가 클립보드에 넣는 표 글(탭·줄바꿈, 따옴표로 감싼 칸)을 칸으로 나눈다. */
export const parseTsv = (source: string): string[][] => {
  const text = source.replace(/\r\n?/g, "\n").replace(/\n$/, "");
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "" && closesQuote(text, i)) quoted = true;
    else if (ch === "\t" || ch === "\n") {
      rows[rows.length - 1].push(cell);
      cell = "";
      if (ch === "\n") rows.push([]);
    } else cell += ch;
  }
  rows[rows.length - 1].push(cell);
  return rows;
};

/** 칸 첫 글자인 따옴표가 칸 전체를 감싸는지. 아니면(「"인용" 뒤 글」) 글자 그대로 둔다. */
const closesQuote = (text: string, start: number): boolean => {
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] !== '"') continue;
    if (text[i + 1] === '"') i++;
    else return i + 1 === text.length || text[i + 1] === "\t" || text[i + 1] === "\n";
  }
  return false;
};

/**
 * 붙여넣을 칸들. 고른 범위가 붙일 표보다 크면 되풀이해 채우고(엑셀과 같다),
 * 표 밖으로 나가는 칸과 잠긴 열은 뺀다.
 */
export const pasteCells = (
  grid: string[][],
  range: TCellRange,
  columns: TSheetColumn[],
  rowCount: number
): (TCellAt & { text: string })[] => {
  const height = grid.length;
  const width = Math.max(...grid.map((line) => line.length));
  const fits = (size: number, unit: number) => (size % unit === 0 ? size : unit);
  const rows = fits(range.bottom - range.top + 1, height);
  const cols = fits(range.right - range.left + 1, width);
  const cells: (TCellAt & { text: string })[] = [];
  for (let r = 0; r < rows && range.top + r < rowCount; r++) {
    for (let c = 0; c < cols && range.left + c < columns.length; c++) {
      if (columns[range.left + c].kind === "locked") continue;
      cells.push({ row: range.top + r, col: range.left + c, text: grid[r % height][c % width] ?? "" });
    }
  }
  return cells;
};

export type TRangeStats = { count: number; sum: number | null; average: number | null };

/** 고른 칸의 개수와, 숫자 항목이면 합계·평균 */
export const rangeStats = (texts: string[][], range: TCellRange, columns: TSheetColumn[]): TRangeStats => {
  let count = 0;
  const numbers: number[] = [];
  for (let r = range.top; r <= range.bottom; r++) {
    for (let c = range.left; c <= range.right; c++) {
      const text = texts[r]?.[c] ?? "";
      if (!text) continue;
      count++;
      if (columns[c]?.kind === "number" && Number.isFinite(Number(text))) numbers.push(Number(text));
    }
  }
  if (!numbers.length) return { count, sum: null, average: null };
  const sum = numbers.reduce((a, b) => a + b, 0);
  const round = (n: number) => Math.round(n * 100) / 100;
  return { count, sum: round(sum), average: round(sum / numbers.length) };
};
