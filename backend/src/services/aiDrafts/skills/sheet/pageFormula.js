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
  const written = parts.map((part, at) => (at % 2 ? part : place(part))).join("");
  const problem = problems[0] ?? formulaProblem(written, { row: cellRow ?? row, column });
  return problem ? { problem } : { formula: written, upTo: [...upTo] };
};

/**
 * 아직 적지 않은 줄이 있는 표에서 오류 글 대신 빈 칸을 보인다. 나눗셈도 빈 줄에서는 늘 #DIV/0!이다.
 * 이 줄까지 모으는 셈(잔액)은 이 줄에 적은 것이 없으면 비워 둔다. 두지 않으면 빈 줄마다 같은 수가 되풀이된다.
 */
export const calmFormula = (formula, upTo = []) => {
  if (upTo.length && !/^=IF\(/i.test(formula)) return `=IF(COUNTA(${upTo.join(",")})=0,"",${formula.slice(1)})`;
  const calm = quietOnBlank(formula);
  const divides = formula.replace(/"(?:[^"]|"")*"/g, "").includes("/");
  return calm === formula && divides && !/IFERROR/i.test(formula) ? `=IFERROR(${formula.slice(1)},"")` : calm;
};
