/**
 * 「모든 칸이 같은 한 값」인 마크다운 표를 걷는다.
 *
 * Alter가 자료가 없을 때 「정보 없음」·빈칸·「-」만 든 표를 그리면, 화면에는 빈 표가, 답 아래에는
 * 엑셀·Word 받기가 붙었다. 낱말 목록으로 막으면 말이 바뀔 때마다 새 낱말이 필요하므로,
 * 낱말이 아니라 모양으로 본다: 본문 칸이 둘 이상이고 모두 같은 값이면 그 표는 알려 주는 것이 없다.
 *
 * 지우지 않는 경우(뜻이 있을 수 있어서):
 * - 그 값에 숫자가 있다(결석 0 · 지각 0 같은 표는 정말 0이라는 답이다).
 * - 본문 칸이 하나뿐이다.
 * - 표를 걷으면 답에 남는 글이 없다.
 * - 칸 몇 개만 같은 값이다(일부만 빈 표는 그대로 그린다).
 *
 * 화면 표·복사·내려받기 단추·파일이 모두 normalizeAlterMarkdown을 거친 글을 쓰므로 판정은 여기 한 곳이다.
 * 코드 블록 안의 표는 normalizeAlterMarkdown이 미리 자리표로 바꿔 두어 건드리지 않는다.
 */

const DELIM = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/;

const isTableLine = (line: string) => line.includes("|") && line.trim().length > 0;

const splitCells = (line: string) => {
  let body = line.trim();
  if (body.startsWith("|")) body = body.slice(1);
  if (body.endsWith("|") && !body.endsWith("\\|")) body = body.slice(0, -1);
  const cells: string[] = [];
  let cur = "";
  for (let i = 0; i < body.length; i += 1) {
    if (body[i] === "\\" && body[i + 1] === "|") {
      cur += "|";
      i += 1;
    } else if (body[i] === "|") {
      cells.push(cur.trim());
      cur = "";
    } else cur += body[i];
  }
  cells.push(cur.trim());
  return cells;
};

/** 칸 값을 견주기 좋게: 꾸밈 기호와 HTML 태그를 걷고 공백을 하나로. */
const cellValue = (cell: string) =>
  cell
    .replace(/<[^>]+>/g, "")
    .replace(/[*_~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();

type TTableSpan = { start: number; end: number };

/** 본문 칸이 모두 같은 한 값이고 숫자가 없으면 그 표가 차지한 줄 범위를 준다. */
const uniformTableAt = (lines: string[], i: number): TTableSpan | null => {
  if (!isTableLine(lines[i]) || i + 1 >= lines.length) return null;
  const delim = lines[i + 1];
  if (!DELIM.test(delim) || !delim.includes("-")) return null;
  let end = i + 2;
  while (end < lines.length && isTableLine(lines[end])) end += 1;
  const cells = lines.slice(i + 2, end).flatMap(splitCells).map(cellValue);
  if (cells.length < 2) return { start: i, end: -end };
  const first = cells[0];
  const uniform = cells.every((cell) => cell === first) && !/\d/.test(first);
  return uniform ? { start: i, end } : { start: i, end: -end };
};

export const dropUniformTables = (text: string): string => {
  if (!text || !text.includes("|")) return text;
  const lines = text.split("\n");
  const spans: TTableSpan[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const span = uniformTableAt(lines, i);
    if (!span) continue;
    if (span.end > 0) spans.push(span);
    // 판정한 표의 나머지 줄은 다시 보지 않는다.
    i = Math.abs(span.end) - 1;
  }
  if (!spans.length) return text;

  const kept = lines.filter((_, idx) => !spans.some((span) => idx >= span.start && idx < span.end));
  const rest = kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  // 표만 있던 답은 그대로 둔다(걷으면 빈 답이 된다).
  if (!rest) return text;
  return rest;
};

export default dropUniformTables;
