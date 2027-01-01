/**
 * HTML 양식의 본문 자리에 넣을 글을 단락과 표로 만든다. No DB.
 *
 * 실제 품의서는 「(본문작성)」 한 자리에 공문 전체(1. 가. 번호 글, 구입 내역 표, 「끝.」)가 들어간다. 전에는 줄을 모두
 * <br>로 이어 표가 「| 품명 | 수량 |」 글자로 남았다. 자리가 단락 하나를 통째로 차지하면 줄마다 같은 서식의 단락으로,
 * 마크다운 표는 진짜 표로 넣는다. 편집기는 칸 안의 표를 그대로 읽고 쓴다.
 */
import { replaceTagPairs } from "../../utils/htmlPairs.js";
import { plainText } from "./tables.js";

const RULE = /^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?$/;
const isRow = (line) => /^\s*\|.*\|\s*$/.test(line);
const EDGE_OPEN = /<(p|div)\b[^<>]*>((?:\s*<(?:span|strong|em|b|i|u)\b[^<>]*>)*)\s*$/i;
const EDGE_CLOSE = /^\s*(?:<\/(?:span|strong|em|b|i|u)>\s*)*<\/(p|div)>/i;
const CELL = "border: 1px solid currentcolor; padding: 4px 6px;";

/** 자리가 단락 하나를 통째로 차지하면 그 단락의 자리와 껍데기. 아니면 null. */
export const wholeParagraph = (src, slot) => {
  const open = src.slice(Math.max(0, slot.start - 1500), slot.start).match(EDGE_OPEN);
  const close = src.slice(slot.end, slot.end + 300).match(EDGE_CLOSE);
  if (!open || !close || open[1].toLowerCase() !== close[1].toLowerCase()) return null;
  return { start: slot.start - open[0].length, end: slot.end + close[0].length, open: open[0].trim(), close: close[0].trim() };
};

/** HTML은 이어진 빈칸을 하나로 줄인다. 공문의 두 칸(「합니다.  끝.」, 항목 들여쓰기)이 남게 한다. */
export const keepGaps = (html) => html.replace(/^[ \t]+/, (gap) => "&nbsp;".repeat(gap.replace(/\t/g, "  ").length)).replace(/ {2,}/g, (gap) => `${"&nbsp;".repeat(gap.length - 1)} `);

const rowCells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((one) => one.trim());

const AMOUNT = /^[\d,.\s]+(?:원|개|권|명|%)?$/;
const tableHtml = (rows, inline) => {
  const [head, ...body] = rows.map(rowCells);
  const width = Math.max(...rows.map((row) => rowCells(row).length));
  const line = (cells, tag) =>
    `<tr>${Array.from({ length: width }, (_, i) => {
      const text = cells[i] || "";
      const align = tag === "th" ? "center" : AMOUNT.test(text) && text ? "right" : "left";
      return `<${tag} style="${CELL}"><p style="text-align: ${align};">${inline(text)}</p></${tag}>`;
    }).join("")}</tr>`;
  return `<table><tbody>${line(head, "th")}${body.map((cells) => line(cells, "td")).join("")}</tbody></table>`;
};

/** 여러 줄 글을 단락과 표의 HTML로. inline은 한 줄 글을 안전한 HTML로 바꾸는 함수. */
export const bodyHtml = (text, shell, inline) => {
  const out = [];
  let rows = [];
  const flush = () => {
    if (rows.length >= 2) out.push(tableHtml(rows, inline));
    else rows.forEach((row) => out.push(`${shell.open}${inline(row)}${shell.close}`));
    rows = [];
  };
  for (const line of String(text || "").split("\n")) {
    if (isRow(line)) {
      if (!RULE.test(line.trim())) rows.push(line);
      continue;
    }
    if (!line.trim() && rows.length) continue;
    flush();
    if (line.trim()) out.push(`${shell.open}${keepGaps(inline(line.trimEnd()))}${shell.close}`);
  }
  flush();
  return out.join("");
};

/** 글에 마크다운 표(줄 둘 이상)가 있는가. */
export const hasTable = (text) => String(text || "").split("\n").filter(isRow).length >= 2;

/**
 * 마크다운 표를 표가 들어갈 수 없는 자리(마크다운 표 칸)에 쓸 줄로 푼다: 두 칸이면 「- 비커: 20개」, 더 많으면 「- 품목: 비커, 수량: 20개, 비고: 새것」.
 * 그대로 넣으면 「|」가 바깥 표의 칸을 갈라 기안문이 깨졌다(2026-12-26 스킬 6차 sk-resp-purchase).
 */
export const flatTables = (text) => {
  const out = [];
  let head = null;
  let count = 0;
  for (const line of String(text || "").split("\n")) {
    if (!isRow(line)) {
      if (head && !count) out.push(head.join(", "));
      head = null;
      out.push(line);
    } else if (!RULE.test(line.trim())) {
      const cells = rowCells(line);
      if (!head) [head, count] = [cells, 0];
      else {
        count += 1;
        if (head.length === 2 && cells[0] && cells[1]) out.push(`- ${cells[0]}: ${cells[1]}`);
        else out.push(`- ${cells.map((cell, i) => (cell && head[i] ? `${head[i]}: ${cell}` : cell)).filter(Boolean).join(", ")}`);
      }
    }
  }
  if (head && !count) out.push(head.join(", "));
  return out.join("\n");
};

/** 칸에 넣었던 HTML 조각을 모델이 읽고 다시 쓸 글로: 단락은 줄, 표는 「| 값 | 값 |」 줄. */
export const bodyText = (html) => {
  const text = String(html || "");
  if (!/<\/?(?:p|div|table|tr|td)\b/i.test(text)) return text;
  const cells = (row) => {
    const values = [];
    replaceTagPairs(row, "td|th", ({ inner }) => String(values.push(plainText(inner))));
    return values.join(" | ");
  };
  return replaceTagPairs(text, "tr", ({ inner }) => `\n| ${cells(inner)} |\n`)
    .replace(/<(?:strong|b)>([^<]*)<\/(?:strong|b)>/gi, "**$1**")
    .replace(/<\/(?:p|div|li)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^<>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => line.trim())
    .join("\n");
};
