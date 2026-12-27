import { columnName, sheetsOf, TBook, TBookSheet, usedSize } from "./book";
import { cellText } from "./cellText";

/** Alter가 읽는 지금 시트. 긴 시트는 앞과 끝의 줄만 담는다(서버의 aiDrafts/skills/sheet/view.js가 읽는다). */
export type TSheetView = {
  active: string;
  /** 고른 칸(「D2:E5」). 없으면 빈 글 */
  selection: string;
  /** 시트마다 이름과 쓰고 있는 자리(「A1:E6」). 비었으면 빈 글 */
  sheets: { name: string; range: string }[];
  /** 열린 시트의 줄. n은 화면의 줄 번호, 수식 칸은 「=B2*C2 → 36000」 */
  rows: { n: number; cells: string[] }[];
  /** 입고 있는 견본 스타일 */
  wears?: string;
};

const HEAD_ROWS = 60;
const TAIL_ROWS = 5;
const COLUMNS = 30;
const MAX_TEXT = 9000;

const rangeOf = (sheet: TBookSheet) => {
  const { rows, columns } = usedSize(sheet);
  return rows ? `A1:${columnName(columns - 1)}${rows}` : "";
};

const rowOf = (book: TBook, sheet: TBookSheet, r: number, columns: number) => {
  const cells = Array.from({ length: Math.min(columns, COLUMNS) }, (_, c) => {
    const cell = sheet.cellData[r]?.[c];
    const text = cellText(book, cell);
    return cell?.f ? `${cell.f} → ${text}` : text;
  });
  while (cells.length && !cells[cells.length - 1]) cells.pop();
  return { n: r + 1, cells };
};

export const sheetView = (book: TBook, activeId: string, selection = ""): TSheetView => {
  const sheets = sheetsOf(book).filter((sheet) => !sheet.hidden);
  const active = sheets.find((sheet) => sheet.id === activeId) ?? sheets[0];
  const { rows: used, columns } = active ? usedSize(active) : { rows: 0, columns: 0 };
  const rows: TSheetView["rows"] = [];
  let length = 0;
  for (let r = 0; active && r < used; r += 1) {
    // 합계는 대개 끝에 있어 끝줄은 늘 보인다.
    if (r < used - TAIL_ROWS && (r >= HEAD_ROWS || length > MAX_TEXT)) continue;
    const row = rowOf(book, active, r, columns);
    length += row.cells.join("\t").length + 1;
    rows.push(row);
  }
  return { active: active?.name ?? "", selection, sheets: sheets.map((sheet) => ({ name: sheet.name, range: rangeOf(sheet) })), rows };
};
