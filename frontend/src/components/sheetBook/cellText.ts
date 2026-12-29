import { SSF } from "xlsx";
import { CELL_TYPE, cellValue, sheetsOf, styleOf, TBook, TBookCell, usedSize } from "./book";

/** 칸에 보이는 글. 수는 표시 형식을 입힌다. */
export const cellText = (book: Pick<TBook, "styles">, cell: TBookCell | null | undefined): string => {
  const value = cellValue(cell);
  if (value === null) return "";
  if (typeof value === "boolean" || cell?.t === CELL_TYPE.boolean) return value ? "TRUE" : "FALSE";
  if (typeof value !== "number") return String(value);
  const pattern = styleOf(book, cell)?.n?.pattern;
  try {
    return SSF.format(pattern || "General", value).trim();
  } catch {
    return String(value); // 엑셀에만 있는 형식이면 수를 그대로 보인다
  }
};

/** 본문 칸에 둘 글의 상한. 검색과 Alter가 읽는 사본이라 원본보다 짧아도 된다. */
const MAX_TEXT = 200000;

/** 표의 줄을 나누는 글자와, 글 화면이 태그·활동 토큰으로 읽는 글자를 풀어 둔다 */
const plain = (text: string) =>
  text
    .replace(/\s*\n\s*/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/</g, "&lt;")
    .replace(/\{\{/g, "{ {");

/**
 * 시트 문서를 글(마크다운 표)로. 예전 화면·검색·Alter가 이 글을 읽는다.
 * 숨긴 시트는 넣지 않는다. 비어 있어도 시트 이름은 남아 본문이 빈 글이 되지 않는다.
 */
export const bookText = (book: TBook): string => {
  const parts: string[] = [];
  let length = 0;
  const push = (line: string) => {
    length += line.length + 1;
    if (length <= MAX_TEXT) parts.push(line);
    return length <= MAX_TEXT;
  };
  for (const sheet of sheetsOf(book)) {
    if (sheet.hidden) continue;
    const { rows, columns } = usedSize(sheet);
    if (!push(`${parts.length ? "\n" : ""}## ${plain(sheet.name)}`)) break;
    if (!rows) continue;
    push("");
    for (let r = 0; r < rows; r += 1) {
      const line = Array.from({ length: columns }, (_, c) => plain(cellText(book, sheet.cellData[r]?.[c])));
      if (!push(`| ${line.join(" | ")} |`)) break;
      if (r === 0) push(`|${" --- |".repeat(columns)}`);
    }
  }
  return parts.join("\n");
};

/** 마크다운 표의 한 줄을 칸으로 나눈다. 「\|」는 칸 안의 글자다. */
const splitLine = (line: string): string[] =>
  line
    .trim()
    .replace(/\\\|/g, "\u0000")
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => markdownText(cell.replace(/\u0000/g, "|")));

const markdownText = (text: string): string =>
  text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|~~|`)(.*?)\1/g, "$2")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\\([\\|*_~`#<>[\]])/g, "$1")
    .trim();

const htmlTable = (html: string): string[][] =>
  Array.from(new DOMParser().parseFromString(html, "text/html").querySelectorAll("tr")).map((row) =>
    Array.from(row.querySelectorAll("th,td")).map((cell) => (cell.textContent || "").trim())
  );

/** 문서의 표를 시트로 옮길 모양으로. 표가 없으면 글을 한 줄씩 한 칸에 넣는다. 이름은 표 바로 앞 제목이다. */
export const tablesOfMarkdown = (markdown: string, fallbackName: string): { name: string; rows: string[][] }[] => {
  const tables: { name: string; rows: string[][] }[] = [];
  let heading = "";
  const nameNext = () => {
    const name = heading || (tables.length ? `${fallbackName} ${tables.length + 1}` : fallbackName);
    heading = "";
    return name;
  };
  const flat = markdown.replace(/<table[\s\S]*?<\/table>/gi, (html) => {
    const rows = htmlTable(html);
    return `\n\n${rows.map((row) => `| ${row.map((cell) => plain(cell)).join(" | ")} |`).join("\n")}\n\n`;
  });
  let open: string[][] | null = null;
  const loose: string[][] = [];
  for (const line of flat.split("\n")) {
    if (/^\s*\|.*\|\s*$/.test(line)) {
      if (!open) {
        open = [];
        tables.push({ name: nameNext(), rows: open });
      }
      if (!/^\s*\|(\s*:?-+:?\s*\|)+\s*$/.test(line)) open.push(splitLine(line));
      continue;
    }
    open = null;
    const title = /^\s{0,3}#{1,6}\s+(.*)$/.exec(line);
    if (title) heading = markdownText(title[1]);
    if (line.trim()) loose.push([markdownText(title ? title[1] : line.replace(/^\s*(?:[-*+]|\d+\.)\s+(?:\[[ x]\]\s*)?/i, ""))]);
  }
  if (tables.length) return tables;
  return loose.length ? [{ name: fallbackName, rows: loose }] : [];
};
