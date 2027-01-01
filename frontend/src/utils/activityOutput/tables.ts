/** 응답 문서에 든 표의 열 합계와 한글 금액. 표는 마크다운 표이거나 HTML 표다(components/markdown/tableMarkdown.ts). */

type TRows = string[][];

const cellText = (text: string) => text.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/\\([^\w\s])/g, "$1").trim();

const cellsOf = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/).map(cellText);

const pipeTables = (markdown: string): TRows[] => {
  const tables: TRows[] = [];
  let rows: TRows | null = null;
  for (const line of markdown.split("\n")) {
    if (!line.trim().startsWith("|")) {
      rows = null;
      continue;
    }
    if (!rows) tables.push((rows = []));
    const cells = cellsOf(line);
    if (!cells.every((cell) => /^:?-+:?$/.test(cell))) rows.push(cells);
  }
  return tables;
};

const htmlTables = (markdown: string): TRows[] => {
  if (!/<table/i.test(markdown)) return [];
  const page = new DOMParser().parseFromString(markdown, "text/html");
  return Array.from(page.querySelectorAll("table")).map((table) =>
    Array.from(table.querySelectorAll("tr")).map((row) => Array.from(row.children).map((cell) => (cell.textContent || "").trim())),
  );
};

export const tablesIn = (markdown: string): TRows[] => [...pipeTables(markdown), ...htmlTables(markdown)].filter((rows) => rows.length > 0);

/**
 * 낸 「응답 문서」의 마크다운 표를 서류답게: 쓰지 않은 빈 줄을 빼고, 수만 적힌 열은 오른쪽으로 맞춘다.
 * 쓰는 동안(isSubmitted가 아닐 때)에는 빈 줄을 남긴다.
 */
export const tidyAnswerTables = (markdown: string, isSubmitted: boolean): string => {
  const lines = markdown.split("\n");
  const made: string[] = [];
  for (let at = 0; at < lines.length; ) {
    let end = at;
    while (end < lines.length && lines[end].trim().startsWith("|")) end += 1;
    if (end - at < 3) {
      end = Math.max(end, at + 1);
      made.push(...lines.slice(at, end));
      at = end;
      continue;
    }
    const [head, rule, ...rows] = lines.slice(at, end);
    const filled = rows.filter((row) => cellsOf(row).some(Boolean));
    const kept = !isSubmitted ? rows : filled.length ? filled : rows.slice(0, 1);
    const marks = rule.trim().replace(/^\|/, "").replace(/\|$/, "").split("|");
    const isRule = marks.every((mark) => /^\s*:?-+:?\s*$/.test(mark));
    const aligned = marks.map((mark, column) => {
      const cells = filled.map((row) => cellsOf(row)[column] || "").filter(Boolean);
      return !mark.includes(":") && cells.length && cells.every((cell) => numberIn(cell) !== null) ? " ---: " : mark;
    });
    made.push(head, isRule ? `|${aligned.join("|")}|` : rule, ...kept);
    at = end;
  }
  return made.join("\n");
};

/** 표의 머리 줄에 있는 열 이름 */
export const tableColumns = (markdown: string): string[] => Array.from(new Set(tablesIn(markdown).flatMap(([head]) => head).filter(Boolean)));

/** 「42,000원」 → 42000. 셀 수가 아니면 null */
export const numberIn = (text: string): number | null => {
  const digits = text.replace(/[,\s₩$]/g, "").replace(/[^\d.]+$/, "");
  return /^-?\d+(\.\d+)?$/.test(digits) ? Number(digits) : null;
};

/** 마지막 줄이 쓴 사람이 적은 합계인가: 위의 합과 같고, 위의 줄보다 채운 칸이 적다 */
const endsWithTotal = (items: { value: number; filled: number }[]) => {
  const last = items[items.length - 1];
  const above = items.slice(0, -1);
  return above.length > 0 && last.value === above.reduce((sum, { value }) => sum + value, 0) && above.every(({ filled }) => filled > last.filled);
};

/** 열의 합. 쓴 사람이 적은 합계 줄은 빼고 더한다. 셀 수가 하나도 없으면 null */
export const columnSum = (markdown: string, column: string): number | null => {
  let sum = 0;
  let found = false;
  for (const [head, ...rows] of tablesIn(markdown)) {
    const at = head.indexOf(column);
    if (at < 0) continue;
    const items = rows.flatMap((row) => {
      const value = numberIn(row[at] || "");
      return value === null ? [] : [{ value, filled: row.filter(Boolean).length }];
    });
    for (const { value } of endsWithTotal(items) ? items.slice(0, -1) : items) sum += value;
    found = found || items.length > 0;
  }
  return found ? Math.round(sum * 1e6) / 1e6 : null;
};

const DIGITS = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
const PLACES = ["", "십", "백", "천"];
const GROUPS = ["", "만", "억", "조"];

/** 223000 → 「이십이만삼천」. 공문서의 금액 적기에 맞춰 1을 줄이지 않는다(「일십만」). */
export const koreanNumber = (value: number): string => {
  if (!Number.isInteger(value) || value <= 0 || value >= 1e16) return "";
  return String(value)
    .split("")
    .reverse()
    .reduce<string[]>((groups, digit, at) => {
      const group = Math.floor(at / 4);
      const word = digit === "0" ? "" : DIGITS[Number(digit)] + PLACES[at % 4];
      groups[group] = word + (groups[group] || "");
      return groups;
    }, [])
    .map((word, group) => (word ? word + GROUPS[group] : ""))
    .reverse()
    .join("");
};
