/**
 * 견본 스타일 시트의 수식. AI는 칸 주소 대신 열 이름을 적고([@수량]*[@단가], SUM([금액])), 여기서 실제 주소로 바꾼다.
 * 제목과 요약 칸의 자리는 화면(frontend/src/components/samples/render/sheet.ts)이 정하므로 AI에게 주소를 세게 하면 어긋난다.
 */
import { columnName } from "./address.js";
import { formulaProblem, namesCell, quietOnBlank } from "./formula.js";

/** 표의 자리. 화면의 견본과 같다: 첫 열은 여백, 머리 줄은 5줄(요약 칸이 있으면 8줄). 0부터 센다 */
const LEFT = 1;
const HEAD = { plain: 4, figures: 7 };

export const placeOf = ({ figures, rowCount }) => {
  const head = figures ? HEAD.figures : HEAD.plain;
  return { left: LEFT, head, first: head + 1, last: head + rowCount };
};
const squash = (name) => String(name).replace(/\s+/g, "").toLowerCase();

const SPAN = /\[([^@^[\]]+)\]\s*:\s*\[([^@^[\]]+)\]/gu;
const NAME = /(?:(?:'((?:[^']|'')+)'|([\p{L}\p{N}_]+))!)?\[([@^]?)([^[\]]+)\]/gu;

/** 「=[@주제]:[@발표]」처럼 범위만 적은 합계 칸(2026-12-29 ch-22d). 한 칸에 값을 여럿 내놓을 수 없으니 더한다. */
const ONLY_RANGE = /^=\s*(\$?[A-Z]{1,3}\$?\d+:\$?[A-Z]{1,3}\$?\d+)\s*$/;

/**
 * @param {string} formula 「=」로 시작한다
 * @param {{ tables: Map<string, { labels: string[], place: object }>, own: string, row?: number, column: number }} at
 *   tables: 시트 이름마다의 표. own: 수식이 있는 시트. row: 표의 줄(요약 칸과 합계는 이 줄이 없다). cellRow: 수식이 놓이는 줄
 * @returns {{ formula: string, upTo: string[] } | { problem: string }} upTo: [^열]로 이 줄까지 모은 칸
 */
export const placeFormula = (formula, { tables, own, row, cellRow, column }) => {
  const problems = [];
  const upTo = new Set();
  const columnOf = (sheet, name) => {
    const table = tables.get(sheet);
    if (!table) return problems.push(`「${sheet}」 시트가 없습니다. 있는 시트: ${[...tables.keys()].join(", ")}`) && null;
    const index = table.labels.findIndex((label) => squash(label) === squash(name));
    if (index < 0) return problems.push(`「${name}」 열이 없습니다. 있는 열: ${table.labels.join(", ")}`) && null;
    return { letter: columnName(table.place.left + index), ...table.place };
  };
  const whole = (from, to = from) => `${from.letter}$${from.first + 1}:${to.letter}$${from.last + 1}`;
  const place = (text) =>
    text
      .replace(SPAN, (_, a, b) => {
        const [from, to] = [columnOf(own, a), columnOf(own, b)];
        return from && to ? whole(from, to) : "";
      })
      .replace(NAME, (_, quoted, bare, mark, name) => {
        const named = quoted?.replace(/''/g, "'") ?? bare;
        const found = columnOf(named ?? own, name);
        if (!found) return "";
        const prefix = named ? `'${named.replace(/'/g, "''")}'!` : "";
        if (!mark) return prefix + whole(found);
        if (row === undefined || named) return problems.push("[@열]과 [^열]은 그 시트의 표 안에서만 쓸 수 있습니다. 표 전체는 [열]입니다.") && "";
        const cell = `${found.letter}${row + 1}`;
        if (mark === "@") return cell;
        upTo.add(cell);
        return `${found.letter}$${found.first + 1}:${cell}`;
      });
  // 따옴표 안의 글은 그대로 둔다
  const parts = formula.trim().split(/("(?:[^"]|"")*")/);
  if (parts.some((part, at) => !(at % 2) && namesCell(part.replace(NAME, " ")))) return { problem: "칸 주소(C6)를 쓰지 말고 열 이름([@열], [열])으로 적으세요." };
  const written = parts.map((part, at) => (at % 2 ? part : place(part))).join("").replace(ONLY_RANGE, "=SUM($1)");
  const problem = problems[0] ?? formulaProblem(written, { row: cellRow ?? row, column });
  return problem ? { problem } : { formula: written, upTo: [...upTo] };
};

const CELL = /(?<![\p{L}\p{N}_$!'.])[A-Z]{1,3}(\d+)(?::[A-Z]{1,3}(\d+))?(?![\p{L}\p{N}_(])/gu;
/** 수만 셈하는 함수. 글을 세는 COUNTIF 따위는 빈 줄에서도 뜻이 달라 두지 않는다. */
const ON_NUMBERS = new Set(["SUM", "PRODUCT", "MAX", "MIN", "ROUND", "ROUNDUP", "ROUNDDOWN", "INT", "ABS"]);

/** 그 줄의 수만 셈하는 수식이 보는 칸들. 다른 줄을 보거나 글을 다루면 빈 배열. branches면 IF로 가르는 셈도 본다 */
const ownNumbers = (formula, row, branches = false) => {
  if (row === undefined || (branches ? /["&$!]/ : /["&$!<>]/).test(formula)) return [];
  if ([...formula.matchAll(/([\p{L}_][\p{L}\p{N}_.]*)\s*\(/gu)].some(([, name]) => !ON_NUMBERS.has(name.toUpperCase()) && !(branches && name.toUpperCase() === "IF"))) return [];
  const cells = [...formula.matchAll(CELL)];
  return cells.every(([, top, bottom]) => Number(top) === row + 1 && Number(bottom ?? top) === row + 1) ? [...new Set(cells.map(([cell]) => cell))] : [];
};

const SUMS_UP = /[A-Z]\d+\s*[-+]\s*[A-Z]/;
/** 비어 있을 때 ""를 내는 수식 */
const MAY_BE_BLANK = /^=IF\(.*,"",/is;
const ADDED = /([-+]\s*)([A-Z]{1,3}\d+)(?![\p{L}\p{N}_(:])/gu;

/**
 * 한 줄에서 비워 둔 수식 칸("")을 더하거나 빼면 #VALUE!가 된다. 늦은 날 수를 적지 않은 학생의 감점이 비어,
 * 제때 낸 학생만 합계가 나오지 않았다(2026-12-28 ch-22d, 세 번 다). 더하고 빼는 그 칸만 0으로 센다(SUM은 글을 건너뛴다).
 */
export const blanksAsZero = (cells, { row, left }) => {
  const blank = new Set(cells.flatMap((value, c) => (typeof value === "string" && MAY_BE_BLANK.test(value) ? [`${columnName(left + c)}${row + 1}`] : [])));
  if (!blank.size) return cells;
  const fix = (text) => text.replace(ADDED, (all, sign, cell) => (blank.has(cell) ? `${sign}SUM(${cell})` : all));
  return cells.map((value) => (typeof value === "string" && value.startsWith("=") ? value.split(/("(?:[^"]|"")*")/).map((part, at) => (at % 2 ? part : fix(part))).join("") : value));
};

/**
 * 아직 적지 않은 줄이 있는 표에서 오류 글 대신 빈 칸을 보인다. 나눗셈도 빈 줄에서는 늘 #DIV/0!이다.
 * 이 줄까지 모으는 셈(잔액)은 이 줄에 적은 수가 없으면 비워 둔다. 두지 않으면 빈 줄마다 같은 수가 되풀이된다.
 * 줄 합계도 비워 둔다. 빈 줄의 0이 평균과 순위에 섞여 네 명의 합계 평균 292.5가 83.57로 나왔다(2026-12-28 시험판 ch-24b).
 * @param {number} [row] 표의 줄. 요약 칸과 합계 줄에는 없다
 */
export const calmFormula = (formula, upTo = [], row) => {
  const guarded = /^=IF(?:ERROR)?\(/i.test(formula);
  if (upTo.length && !/^=IF\(/i.test(formula)) return `=IF(COUNT(${upTo.join(",")})=0,"",${formula.slice(1)})`;
  // 칸으로 나누는 셈은 빈 줄에서 늘 오류라 아래의 IFERROR로 넉넉하다
  const cells = guarded || /\/\s*[A-Z]/.test(formula) ? [] : ownNumbers(formula, row);
  if (cells.length) {
    const body = formula.slice(1);
    // 셈하는 칸 가운데 비워 둔 수식 칸("")이 있으면 #VALUE!가 된다
    return `=IF(COUNT(${cells.join(",")})=0,"",${/[-+*/]/.test(body) ? `IFERROR(${body},"")` : body})`;
  }
  // 「사흘 넘게 늦으면 0점, 아니면 요소합-감점」처럼 가르면서 빼고 더하는 셈은 빈 줄에서 #VALUE!나 0이 된다
  const branched = /^=IF\(/i.test(formula) && SUMS_UP.test(formula) ? ownNumbers(formula, row, true) : [];
  if (branched.length) return `=IF(COUNT(${branched.join(",")})=0,"",IFERROR(${formula.slice(1)},""))`;
  const calm = quietOnBlank(formula);
  const divides = formula.replace(/"(?:[^"]|"")*"/g, "").includes("/");
  return calm === formula && divides && !/IFERROR/i.test(formula) ? `=IFERROR(${formula.slice(1)},"")` : calm;
};
