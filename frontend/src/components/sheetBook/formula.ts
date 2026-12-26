import { columnIndex, columnName } from "./book";

/**
 * 글("…")·시트 이름('…')·열 전체(A:C)·행 전체(1:3)·칸 주소·그 밖. 함수 이름(LOG10)과 다른 시트 이름의 일부는 주소로 보지 않는다.
 * 이름에는 ASCII 밖 글자도 쓰인다.
 */
const PIECE =
  /("(?:[^"]|"")*"|'(?:[^']|'')*')|(\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3})(?![\w(.!])|(\$?\d{1,7}:\$?\d{1,7})(?![\w(.!])|(\$?[A-Za-z]{1,3}\$?\d{1,7})(?![\w(.!])|[\w.\u0080-\uffff]+|[^"'$\w\u0080-\uffff]+|./g;
/** 주소 하나의 열과 행. 열 전체는 행이, 행 전체는 열이 없다. */
const ADDRESS = /^(\$?)([A-Za-z]*)(\$?)(\d*)$/;

const shiftAddress = (address: string, rows: number, columns: number): string | null => {
  const [, fixedColumn, column, fixedRow, row] = ADDRESS.exec(address) ?? [];
  // 행 전체의 「$」는 열 자리에서 읽힌다
  const isRowFixed = column ? fixedRow : fixedColumn || fixedRow;
  const c = column && !fixedColumn ? columnIndex(column) + columns : columnIndex(column || "A");
  const r = row && !isRowFixed ? Number(row) + rows : Number(row || 1);
  if (c < 0 || r < 1) return null;
  return `${column ? fixedColumn + columnName(c) : ""}${row ? isRowFixed + r : ""}`;
};

/** 수식을 아래로 rows, 오른쪽으로 columns만큼 옮겨 적은 것. 「$」로 묶은 자리는 그대로다. */
export const shiftFormula = (formula: string, rows: number, columns: number): string =>
  formula.replace(PIECE, (all, quoted, wholeColumns, wholeRows, cell) => {
    if (quoted || !(wholeColumns || wholeRows || cell)) return all;
    const moved = all.split(":").map((address: string) => shiftAddress(address, rows, columns));
    return moved.includes(null) ? "#REF!" : moved.join(":");
  });

/** 수식 안에서 이름으로 쓰인 낱말들(칸 주소·글·함수 이름은 뺀다) */
export const namesIn = (formula: string): string[] =>
  (formula.replace(/"(?:[^"]|"")*"|'(?:[^']|'')*'!?/g, " ").match(/[A-Za-z_\\\u0080-\uffff][\w.\\\u0080-\uffff]*(?![\w.\\\u0080-\uffff]*[(!])/g) || []).filter(
    (word) => !/^\$?[A-Za-z]{1,3}\$?\d+$/.test(word)
  );

/**
 * 다른 것에 기대지 않는 수식인가. 이름을 붙인 범위와 표·다른 파일(대괄호)은 읽지 않으므로, 그것을 쓰는 수식은
 * 그대로 적으면 엑셀이 파일이 깨졌다고 한다. 계산해 둔 값만 남긴다.
 * @param names 파일에 있는 이름들(소문자)
 */
export const standsAlone = (formula: string, names: Set<string>): boolean =>
  !formula.replace(/"(?:[^"]|"")*"/g, "").includes("[") && !(names.size && namesIn(formula).some((word) => names.has(word.toLowerCase())));
