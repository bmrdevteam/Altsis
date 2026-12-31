/** 응답 문서에 든 표의 열 합계와 한글 금액. 표는 마크다운 표이거나 HTML 표다(components/markdown/tableMarkdown.ts). */

type TRows = string[][];

const cellText = (text: string) => text.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/\\([^\w\s])/g, "$1").trim();

const pipeTables = (markdown: string): TRows[] => {
  const tables: TRows[] = [];
  let rows: TRows | null = null;
  for (const line of markdown.split("\n")) {
    if (!line.trim().startsWith("|")) {
      rows = null;
      continue;
    }
    if (!rows) tables.push((rows = []));
    const cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/).map(cellText);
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

/** 표의 머리 줄에 있는 열 이름 */
export const tableColumns = (markdown: string): string[] => Array.from(new Set(tablesIn(markdown).flatMap(([head]) => head).filter(Boolean)));

const numberIn = (text: string): number | null => {
  const digits = text.replace(/[,\s₩$]|원$/g, "");
  return /^-?\d+(\.\d+)?$/.test(digits) ? Number(digits) : null;
};

const TOTAL_ROW = /^(합\s*계|총\s*계|소\s*계|계|sub\s*total|total)$/i;

/** 열의 합. 사용자가 적은 합계 줄은 빼고 더한다. 셀 수가 하나도 없으면 null */
export const columnSum = (markdown: string, column: string): number | null => {
  let sum = 0;
  let found = false;
  for (const [head, ...rows] of tablesIn(markdown)) {
    const at = head.indexOf(column);
    if (at < 0) continue;
    for (const row of rows) {
      const value = numberIn(row[at] || "");
      if (value === null || row.some((cell) => TOTAL_ROW.test(cell))) continue;
      sum += value;
      found = true;
    }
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
