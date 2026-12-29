/**
 * AI가 쓴 수식을 시트에 넣기 전에 본다. 셈은 시트가 하므로 여기서는 셈할 수 있는 꼴인지만 본다.
 * 쓸 수 있는 함수는 시트 엔진이 알고, 저장한 파일을 엑셀에서 열어도 그대로 셈하는 것이다
 * (엑셀 2007 뒤에 생긴 함수는 파일에 다른 이름으로 적혀야 해서 뺀다).
 */
import { readCell, readColumn } from "./address.js";

export const FUNCTIONS = Object.freeze(
  `SUM SUMIF SUMIFS SUMPRODUCT SUBTOTAL PRODUCT AVERAGE AVERAGEIF AVERAGEIFS MEDIAN MODE MIN MAX LARGE SMALL RANK COUNT COUNTA COUNTBLANK COUNTIF COUNTIFS
STDEV STDEVP VAR VARP PERCENTILE QUARTILE PERCENTRANK FREQUENCY CORREL SLOPE INTERCEPT TRIMMEAN GEOMEAN
ROUND ROUNDUP ROUNDDOWN MROUND CEILING FLOOR INT TRUNC MOD QUOTIENT ABS SIGN SQRT POWER EXP LN LOG LOG10 PI GCD LCM SIN COS TAN RADIANS DEGREES RAND RANDBETWEEN
IF AND OR NOT IFERROR TRUE FALSE ISBLANK ISNUMBER ISTEXT ISERROR ISNA ISEVEN ISODD NA
VLOOKUP HLOOKUP LOOKUP INDEX MATCH CHOOSE OFFSET INDIRECT ROW ROWS COLUMN COLUMNS ADDRESS
DATE DATEVALUE DATEDIF DAY MONTH YEAR WEEKDAY WEEKNUM TODAY NOW EDATE EOMONTH NETWORKDAYS WORKDAY TIME TIMEVALUE HOUR MINUTE SECOND
LEFT RIGHT MID LEN FIND SEARCH SUBSTITUTE REPLACE TRIM CLEAN UPPER LOWER PROPER CONCATENATE REPT TEXT VALUE EXACT CHAR CODE
PMT FV PV NPER RATE`.split(/\s+/)
);
const KNOWN = new Set(FUNCTIONS);

/** 글("…")과 다른 시트를 가리킨 자리를 뺀 나머지 */
const ownPart = (formula) =>
  formula.replace(/"(?:[^"]|"")*"/g, " ").replace(/(?:'(?:[^']|'')*'|[\p{L}\p{N}_.]+)!\$?[A-Za-z]{1,3}\$?\d*(?::\$?[A-Za-z]{1,3}\$?\d*)?/gu, " ");

const balanced = (text) => {
  let depth = 0;
  for (const char of text) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
};

/** 옮겨 채운 칸에서의 자리: 「$」가 없으면 그만큼 옮긴다. */
const moved = (ref, shift) => {
  const [, fixedColumn, , fixedRow] = /^(\$?)([A-Za-z]+)(\$?)/.exec(ref);
  const cell = readCell(ref);
  return cell && { row: cell.row + (fixedRow ? 0 : shift.rows), column: cell.column + (fixedColumn ? 0 : shift.columns) };
};

const REFERENCE = /(?<![\p{L}\p{N}_.$])(\$?[A-Za-z]{1,3}\$?\d{1,7})(?::(\$?[A-Za-z]{1,3}\$?\d{1,7}))?(?![\p{L}\p{N}_.(])/gu;
const WHOLE = /(?<![\p{L}\p{N}_.$])\$?([A-Za-z]{1,3}):\$?([A-Za-z]{1,3})(?![\p{L}\p{N}_.(])/gu;

/** 칸이나 열의 주소가 적혀 있는가. 다른 시트를 가리킨 것은 뺀다 */
export const namesCell = (text) => [REFERENCE, WHOLE].some((pattern) => ownPart(text).search(pattern) >= 0);

const pointsAt = (text, cell, shift) => {
  for (const [, from, to = from] of text.matchAll(REFERENCE)) {
    const [a, b] = [moved(from, shift), moved(to, shift)];
    if (!a || !b) continue;
    const inRows = cell.row >= Math.min(a.row, b.row) && cell.row <= Math.max(a.row, b.row);
    if (inRows && cell.column >= Math.min(a.column, b.column) && cell.column <= Math.max(a.column, b.column)) return true;
  }
  for (const [, from, to] of text.matchAll(WHOLE)) {
    const [a, b] = [readColumn(from), readColumn(to)];
    if (a !== null && b !== null && cell.column >= Math.min(a, b) && cell.column <= Math.max(a, b)) return true;
  }
  return false;
};

/**
 * 수식에서 걸리는 것 하나. 없으면 null
 * @param {string} formula 「=」로 시작한다
 * @param {{ row: number, column: number }} cell 넣을 칸
 * @param {{ rows: number, columns: number }} [shift] 첫 칸에서 옮겨 채운 만큼
 */
export const formulaProblem = (formula, cell, shift = { rows: 0, columns: 0 }) => {
  const quotes = (formula.match(/"/g) || []).length;
  const text = ownPart(formula);
  if (formula.length < 2 || quotes % 2 || !balanced(text)) return "수식의 괄호나 따옴표가 맞지 않습니다.";
  const unknown = [...text.matchAll(/([\p{L}_][\p{L}\p{N}_.]*)\s*\(/gu)].map(([, name]) => name.toUpperCase()).filter((name) => !KNOWN.has(name));
  if (unknown.length) return `${[...new Set(unknown)].join(", ")} 함수는 쓸 수 없습니다. 쓸 수 있는 함수로 바꾸세요.`;
  if (pointsAt(text, cell, shift)) return "수식이 자기 칸을 셈에 넣었습니다. 범위에서 그 칸을 빼세요.";
  return null;
};

/** 볼 칸이 모두 비면 #DIV/0!·#N/A·#NUM!이 되는 함수. 합계는 0이 나오고, 나눗셈은 다른 까닭의 오류를 가리므로 두지 않는다. */
const FAILS_ON_BLANK = /(?<![\p{L}\p{N}_.])(?:AVERAGE|AVERAGEIFS?|MEDIAN|MODE|STDEV|VAR|LARGE|SMALL|PERCENTILE|QUARTILE|RANK)\s*\(/iu;

/** 아직 적지 않은 칸을 셈하는 평균 따위를, 값이 들어올 때까지 빈 칸으로 보이게 감싼다. */
export const quietOnBlank = (formula) => {
  const text = ownPart(formula);
  return FAILS_ON_BLANK.test(text) && !/ISERROR|IFERROR/i.test(text) ? `=IFERROR(${formula.slice(1)},"")` : formula;
};
