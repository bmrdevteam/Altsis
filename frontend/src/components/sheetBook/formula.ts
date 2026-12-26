import { columnIndex, columnName } from "./book";

/** 글("…")·시트 이름('…')·칸 주소·그 밖. 함수 이름(LOG10)과 다른 시트 이름의 일부는 주소로 보지 않는다. 이름에는 ASCII 밖 글자도 쓰인다. */
const PIECE = /("(?:[^"]|"")*"|'(?:[^']|'')*')|(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})(?![\w(.!])|[\w.\u0080-\uffff]+|[^"'$\w\u0080-\uffff]+|./g;

/** 수식을 아래로 rows, 오른쪽으로 columns만큼 옮겨 적은 것. 「$」로 묶은 자리는 그대로다. */
export const shiftFormula = (formula: string, rows: number, columns: number): string =>
  formula.replace(PIECE, (all, quoted, fixedColumn, column, fixedRow, row) => {
    if (quoted || !column) return all;
    const c = fixedColumn ? columnIndex(column) : columnIndex(column) + columns;
    const r = fixedRow ? Number(row) : Number(row) + rows;
    if (c < 0 || r < 1) return "#REF!";
    return `${fixedColumn}${columnName(c)}${fixedRow}${r}`;
  });

/** 수식 안에서 이름으로 쓰인 낱말들(칸 주소·글·함수 이름은 뺀다) */
export const namesIn = (formula: string): string[] =>
  (formula.replace(/"(?:[^"]|"")*"|'(?:[^']|'')*'!?/g, " ").match(/[A-Za-z_\\\u0080-\uffff][\w.\\\u0080-\uffff]*(?![\w.\\\u0080-\uffff]*[(!])/g) || []).filter(
    (word) => !/^\$?[A-Za-z]{1,3}\$?\d+$/.test(word)
  );
