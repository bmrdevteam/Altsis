/**
 * 글 속 표의 합계 열을 코드로 셈한다. No domain imports.
 * 글 네 편을 채점한 표에서 2+2+8을 14로 적고 순위까지 냈다(2026-12-26 teacher 10차 tc-grade-essays). 다음 턴에 스스로 고쳤지만
 * 교사가 먼저 옮겨 적을 수 있는 값이다. 어느 열이 더하는 열인지는 표가 스스로 보인 줄(맞게 셈한 줄이 더 많은 풀이)로만 정한다.
 */
const SUM = "합";
const TOTAL_SCORE = "총점";
const MIN_RIGHT = 2;

const cellsOf = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.replace(/\*/g, "").trim());
export const isTableRow = (line) => /^\s*\|.*\|\s*$/.test(line);
const isRule = (line) => /^\s*\|[\s:|-]+\|\s*$/.test(line);
const numberIn = (cell) => {
  const m = String(cell || "").match(/^(-?\d[\d,]*(?:\.\d+)?)(?:\s*\/\s*\d+)?\D{0,3}$/);
  return m ? Number(m[1].replace(/,/g, "")) : NaN;
};
const isTotalHead = (cell) => cell.includes(SUM) || cell.includes(TOTAL_SCORE);

/**
 * 한 줄이 둘로 끊긴 표를 붙인다. 이어진 두 줄이 모두 칸이 모자라고 칸 수의 합이 머리 줄과 같을 때만이다
 * (「| 배드민턴 | 7 | 6 | 1 |」 다음 줄에 「| 0 |」, 2026-12-26 teacher 12차 tc-club-assign).
 */
export const joinSplitRows = (text) => {
  const lines = String(text || "").split("\n");
  let width = 0;
  for (let i = 1; i < lines.length; i += 1) {
    if (!isTableRow(lines[i])) width = 0;
    else if (isRule(lines[i]) && isTableRow(lines[i - 1])) width = cellsOf(lines[i - 1]).length;
    else if (width && !isRule(lines[i - 1])) {
      const [above, here] = [cellsOf(lines[i - 1]).length, cellsOf(lines[i]).length];
      if (above < width && here < width && above + here === width) lines.splice(i - 1, 2, `${lines[i - 1].trimEnd()}${lines[i].trim().slice(1)}`);
    }
  }
  return lines.join("\n");
};

/** @returns {{ head: string[], rows: string[][] }[]} */
export const tablesIn = (text) => {
  const lines = String(text || "").split("\n");
  const tables = [];
  for (let i = 1; i < lines.length; i += 1) {
    if (!isRule(lines[i]) || !isTableRow(lines[i - 1])) continue;
    const rows = [];
    for (let j = i + 1; j < lines.length && isTableRow(lines[j]); j += 1) rows.push(cellsOf(lines[j]));
    tables.push({ head: cellsOf(lines[i - 1]), rows });
  }
  return tables;
};

/** 머리줄과 칸 수가 다른 줄의 첫 칸들. 칸이 밀리면 등급이 점수 자리에 보인다(2026-12-31 비교 측정). */
export const crookedRows = (text) => tablesIn(text).flatMap(({ head, rows }) => rows.filter((row) => row.length !== head.length).map((row) => row[0]));

/** 합계 바로 왼쪽 span칸을 더한 값과 적힌 합계를 견준다. 수가 아닌 칸이 든 줄은 세지 않는다. */
const compare = (rows, at, span) => {
  const checked = rows
    .map((row) => ({ parts: row.slice(at - span, at).map(numberIn), said: numberIn(row[at]), label: row[0] }))
    .filter((one) => [...one.parts, one.said].every(Number.isFinite))
    .map((one) => ({ ...one, sum: Math.round(one.parts.reduce((a, b) => a + b, 0) * 100) / 100 }));
  return { right: checked.filter((one) => Math.abs(one.sum - one.said) < 0.11), wrong: checked.filter((one) => Math.abs(one.sum - one.said) >= 0.11) };
};

/** @returns {{ label: string, parts: number[], said: number, sum: number }[]} 합계가 틀린 줄 */
export const wrongTableSums = (text) =>
  tablesIn(text).flatMap(({ head, rows }) => {
    const at = head.findIndex(isTotalHead);
    if (at < 2) return [];
    const tries = Array.from({ length: at - 1 }, (_, i) => compare(rows, at, i + 2));
    const best = tries.reduce((a, b) => (b.right.length > a.right.length ? b : a));
    return best.right.length >= MIN_RIGHT && best.wrong.length < best.right.length ? best.wrong : [];
  });

export const wrongSumLines = (wrong) => wrong.map((one) => `- 「${one.label}」 줄: ${one.parts.join(" + ")} = ${one.sum}인데 ${one.said}라고 적음`);
