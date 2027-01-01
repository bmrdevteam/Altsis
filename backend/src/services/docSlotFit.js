/**
 * 기안문 칸에 넣는 값을 그 칸이 놓인 자리의 모양으로 바꾼다.
 *
 * 2026-12-22 사용자: 「내용은 들어가는데 스타일이 반영이 안 돼요」. AI는 마크다운 글을 쓰는데 기안문 표는
 * HTML이다. 글을 그대로 끼우면 표 칸 안에서 줄바꿈이 한 칸 띄어쓰기로 사라지고 「**」·「###」가 글자로 보였으며,
 * 빈 칸을 채울 때 칸 안의 단락 서식(정렬·글꼴·크기)까지 통째로 지워졌다. 칸 셋을 나눠 다룬다.
 *  - HTML 빈 칸: 칸의 단락·글꼴 껍데기를 남기고 줄마다 같은 껍데기의 단락으로 넣는다.
 *  - HTML 단락 안의 (작성) 칸: 줄을 <br>로 잇는다(바깥 서식은 그대로 남음).
 *  - 마크다운 표 칸: 줄바꿈이 표를 깨므로 <br>로 잇고, 값 속의 표는 줄 목록으로 푼다.
 * 개조식 「-」·「1.」·「가.」는 글자 그대로 둔다(번호 목록으로 바꾸면 기안 번호 체계가 바뀐다).
 */

import { bodyHtml, flatTables, hasTable } from "./docForm/body.js";

const HTML_GIVEN = /<\/?(?:p|br|strong|b|em|i|u|span|ul|ol|li|div)\b/i;
const WRAP_OPEN = /^\s*<(p|div|span|strong|em|b|i|u|h[1-6])\b[^<>]*>/i;
const BLOCK_NAMES = /^(?:p|div|h[1-6])$/i;
const OPENING = /<(td|th|p|li|div)\b[^<>]*>/gi;

const escapeHtml = (text) =>
  text
    .replace(/&(?![a-z]+;|#\d+;)/gi, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/** 마크다운 한 줄을 HTML 글로: 굵게만 살리고, 제목 표시(#)는 굵은 글로 바꾼다. */
export const inlineHtml = (line, given) => {
  if (given) return line;
  const heading = line.match(/^#{1,6}\s+(.*)$/);
  const body = escapeHtml(heading ? heading[1] : line).replace(/\*\*([^*\n]+)\*\*|__([^_\n]+)__/g, (_, a, b) => `<strong>${a || b}</strong>`);
  return heading ? `<strong>${body.replace(/<\/?strong>/g, "")}</strong>` : body;
};

/** 빈 줄을 빼고 줄 끝 공백을 지운 줄 목록. */
const textLines = (text) =>
  String(text || "")
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => line.trim());

/** 빈 칸 안의 여는 꼬리표(단락·글꼴 껍데기)와 그 닫는 꼬리표. 없으면 <p>. */
export const cellShell = (inner) => {
  let rest = String(inner || "");
  const names = [];
  let open = "";
  for (let m = rest.match(WRAP_OPEN); m; m = rest.match(WRAP_OPEN)) {
    open += m[0].trim();
    names.push(m[1].toLowerCase());
    rest = rest.slice(m[0].length);
  }
  const close = names.slice().reverse().map((name) => `</${name}>`).join("");
  if (names.some((name) => BLOCK_NAMES.test(name))) return { open, close };
  return { open: `<p>${open}`, close: `${close}</p>` };
};

/** pos가 HTML 칸·단락 안인가: 그 앞에서 열린 td·th·p·li·div가 다 닫히지 않았다. */
export const insideHtmlBlock = (src, pos) => {
  const before = String(src || "").slice(0, pos);
  const depth = {};
  for (const m of before.matchAll(OPENING)) depth[m[1].toLowerCase()] = (depth[m[1].toLowerCase()] || 0) + 1;
  for (const m of before.matchAll(/<\/(td|th|p|li|div)\s*>/gi)) depth[m[1].toLowerCase()] = (depth[m[1].toLowerCase()] || 0) - 1;
  return Object.values(depth).some((n) => n > 0);
};

/** pos가 놓인 줄이 마크다운 표 줄인가. */
const onMdTableLine = (src, pos) => {
  const text = String(src || "");
  const start = text.lastIndexOf("\n", pos - 1) + 1;
  return /^\s*\|/.test(text.slice(start, pos));
};

/**
 * 칸 하나에 넣을 값. src는 양식 원문(칸 위치는 이 원문 기준), slot은 resolveDocResponseSlots 한 칸.
 * @param {string} src
 * @param {{ start: number, raw?: string, cell?: string }} slot
 * @param {string} value
 */
export const fitSlotValue = (src, slot, value) => {
  const text = String(value || "").trim();
  const given = HTML_GIVEN.test(text);
  const lines = textLines(text);
  if (!lines.length) return text;
  if (slot.cell === "html") {
    if (/<(?:p|div|ul|ol)\b/i.test(text)) return text;
    const { open, close } = cellShell(slot.raw);
    if (!given && hasTable(text)) return bodyHtml(text, { open, close }, (line) => inlineHtml(line, false));
    return lines.map((line) => `${open}${inlineHtml(line, given)}${close}`).join("");
  }
  if (slot.cell === "md" || onMdTableLine(src, slot.start)) return textLines(flatTables(text)).join("<br>");
  if (insideHtmlBlock(src, slot.start)) return lines.map((line) => inlineHtml(line, given)).join("<br>");
  return text;
};
