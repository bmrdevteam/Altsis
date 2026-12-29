/**
 * 채울 자리 하나의 값을 원문에 넣을 고침(글자 위치와 글)으로 바꾼다. No DB.
 * 양식 골격은 여기서 만든 고침 밖에서는 한 글자도 바뀌지 않는다.
 */
import { fitSlotValue, inlineHtml } from "../docSlotFit.js";
import { bodyHtml, bodyText, keepGaps, wholeParagraph } from "./body.js";
import { plainText } from "./tables.js";

const squash = (text) => String(text || "").replace(/[\s「」'"]/g, "").toLowerCase();
const CHECK_YES = new Set(["예", "네", "yes", "y", "true", "체크", "해당", "동의", "o"]);
const CHECKED = /[☑☒■✓✔]|\[[xXvV✓]\]/;
const ANY_BOX = /[□☐◻▢☑☒■✓✔]|\[[ xXvV✓]?\]/g;

/** 고르는 칸: 고른 보기의 번호와 보기에 없는 말. */
export const pickOptions = (slot, value) => {
  const text = plainText(value);
  const glyphs = text.match(ANY_BOX) || [];
  if (glyphs.length === slot.boxes.length && glyphs.some((one) => CHECKED.test(one))) {
    return { picked: glyphs.flatMap((one, i) => (CHECKED.test(one) ? [i] : [])), unknown: [] };
  }
  const exact = slot.options.findIndex((one) => squash(one) === squash(text));
  if (exact >= 0) return { picked: [exact], unknown: [] };
  if (slot.options.length === 1 && CHECK_YES.has(squash(text))) return { picked: [0], unknown: [] };
  const picked = [];
  const unknown = [];
  for (const word of text.replace(ANY_BOX, " ").split(/[,，、/\n]/).map((one) => one.trim()).filter(Boolean)) {
    const same = slot.options.findIndex((one) => squash(one) === squash(word));
    const near = slot.options.flatMap((one, i) => (squash(one).startsWith(squash(word)) || squash(word).startsWith(squash(one)) ? [i] : []));
    const hit = same >= 0 ? same : near.length === 1 ? near[0] : -1;
    if (hit < 0) unknown.push(word);
    else if (!picked.includes(hit)) picked.push(hit);
  }
  return { picked, unknown };
};

/** 이 자리에 넣을 수 없는 값이면 고칠 말, 넣을 수 있으면 "". */
export const slotIssue = (slot, value) => {
  if (slot.kind === "check") {
    const { picked, unknown } = pickOptions(slot, value);
    if (unknown.length || !picked.length) return `「${slot.name}」의 보기에 없는 값: ${(unknown.length ? unknown : [value]).join(", ")}. 보기: ${slot.options.join(" / ")}`;
  }
  if (slot.kind === "rows") {
    const { wrong } = parseRows(slot, value);
    if (wrong.length) return `품목 줄은 「${slot.columns.join(" | ")}」 ${slot.columns.length}칸이어야 합니다. 맞지 않는 줄: ${wrong.slice(0, 3).join(", ")}`;
  }
  return "";
};

const CHECK_MARK = (raw) => (raw.startsWith("[") ? "[v]" : "☑");

const RULE = /^[\s|:-]*-{2,}[\s|:-]*$/;

/** 품목표 값(줄마다 「값 | 값」)을 칸 배열로. 모델이 머리 줄이나 번호를 붙여 써도 읽는다. wrong은 칸 수가 맞지 않는 줄. */
export const parseRows = (slot, value) => {
  const n = slot.columns.length;
  const lines = [];
  const wrong = [];
  for (const raw of String(value || "").split(/\n|<br\s*\/?>/i)) {
    const line = raw.trim().replace(/^\|/, "");
    if (!line.trim() || RULE.test(line)) continue;
    let cells = line.split("|").map((one) => one.trim());
    // 끝의 「|」는 줄을 닫는 것일 수도, 마지막 칸을 비운 것일 수도 있다. 칸 수로 가린다.
    while (cells.length > n && !cells[cells.length - 1]) cells.pop();
    if (cells.length === n + 1 && /^(?:\d{1,3}[.)]?|번호|순번|연번)?$/.test(cells[0])) cells = cells.slice(1);
    if (cells.map(squash).join("|") === slot.columns.map(squash).join("|")) continue;
    if (!cells.some(Boolean)) continue;
    if (cells.length !== n) wrong.push(line.trim().slice(0, 60));
    else lines.push(cells);
  }
  return { lines, wrong };
};

const pseudo = (kind, cell) => (kind === "html" ? { cell: "html", raw: cell.raw, start: cell.start } : { cell: "md", raw: cell.raw, start: cell.start });
const cellText = (src, kind, cell, value) => {
  const text = fitSlotValue(src, pseudo(kind, cell), value);
  return kind === "md" ? ` ${text} ` : text;
};

const applyLocal = (text, base, edits) =>
  [...edits].sort((a, b) => b.start - a.start).reduce((out, one) => out.slice(0, one.start - base) + one.text + out.slice(one.end - base), text);

/** 한 줄의 칸 값(번호 칸은 차례로)을 고침으로. */
const lineEdits = (src, slot, kind, cells, values, no) => {
  let at = 0;
  return cells.flatMap((cell, i) => {
    const value = i === slot.counter ? String(no) : values[at++];
    return value ? [{ start: cell.start, end: cell.end, text: cellText(src, kind, cell, value) }] : [];
  });
};

/** 양식의 빈 줄보다 품목이 많을 때 마지막 빈 줄을 베껴 늘린다. 줄에 적힌 번호는 이어서 센다. */
const addedRows = (src, slot, kind, extra) => {
  const { table, last } = slot.rowRange;
  const row = table.rows[last];
  if (row.cells.some((cell) => cell.rowspan > 1)) return null;
  const cells = slot.lines[slot.lines.length - 1];
  const number = row.cells.find((cell) => /^\d{1,3}[.)]?$/.test(cell.text));
  const text = extra
    .map((values, i) => {
      const edits = lineEdits(src, slot, kind, cells, values, slot.count + i + 1);
      if (number) edits.push({ start: number.start, end: number.end, text: number.raw.replace(/\d{1,3}(?![^<]*>)/, (n) => String(Number(n) + i + 1)) });
      return applyLocal(src.slice(row.start, row.end), row.start, edits);
    })
    .join(kind === "md" ? "\n" : "");
  // 늘린 줄을 덮는 합친 칸(왼쪽 「구입 내역」 등)은 그만큼 더 덮는다.
  const covering = [...new Set(table.grid[last].filter((cell) => cell && cell.row < last))];
  const spans = covering.map((cell) => ({
    start: cell.open.start,
    end: cell.open.start + cell.open.text.length,
    text: cell.open.text.replace(/(\browspan\s*=\s*["']?)(\d+)/i, (_, head, n) => `${head}${Number(n) + extra.length}`),
  }));
  return [{ start: row.end, end: row.end, text: kind === "md" ? `\n${text}` : text }, ...spans];
};

const rowEdits = (src, slot, value) => {
  const kind = slot.rowRange.table.kind;
  const { lines } = parseRows(slot, value);
  const edits = lines.slice(0, slot.count).flatMap((values, i) => lineEdits(src, slot, kind, slot.lines[i], values, i + 1));
  const extra = lines.slice(slot.count);
  if (extra.length) edits.push(...(addedRows(src, slot, kind, extra) || []));
  return edits;
};

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const wallWords = (slot, value) => {
  const text = String(value || "").trim();
  const day = slot.kind === "date" && text.match(ISO_DAY);
  if (day) return `${day[1]}년 ${Number(day[2])}월 ${Number(day[3])}일`;
  const time = slot.kind === "time" && text.match(/^(\d{1,2}):(\d{2})$/);
  return time ? `${Number(time[1])}시 ${time[2]}분` : text;
};

/**
 * @param {string} src 양식 원문
 * @param {object} slot 채울 자리
 * @param {string} value
 * @returns {Array<{ start: number, end: number, text: string }>}
 */
export const slotEdits = (src, slot, value) => {
  if (slot.kind === "check") {
    return pickOptions(slot, value).picked.map((i) => ({ start: slot.boxes[i].start, end: slot.boxes[i].end, text: CHECK_MARK(slot.boxes[i].raw) }));
  }
  if (slot.kind === "rows") return rowEdits(src, slot, value);
  if (slot.kind === "person" && slot.cell) return [{ start: slot.start, end: slot.end, text: fitSlotValue(src, slot, plainText(value)) }];
  if (slot.kind === "person" || slot.kind === "number" || slot.kind === "day") return [{ start: slot.start, end: slot.end, text: plainText(value).replace(/</g, "&lt;") }];
  const text = bodyText(value).trim();
  const paragraph = !slot.kind && !slot.cell && text.includes("\n") ? wholeParagraph(src, slot) : null;
  if (paragraph) return [{ start: paragraph.start, end: paragraph.end, text: bodyHtml(text, paragraph, (line) => inlineHtml(line, false)) }];
  if (!slot.kind && !slot.cell && !text.includes("\n") && wholeParagraph(src, slot)) return [{ start: slot.start, end: slot.end, text: keepGaps(inlineHtml(text, false)) }];
  return [{ start: slot.start, end: slot.end, text: `${slot.lead || ""}${fitSlotValue(src, slot, wallWords(slot, value))}${slot.pad || ""}` }];
};

/** 고침들을 뒤에서부터 넣는다. */
export const applyEdits = (src, edits) => applyLocal(String(src || ""), 0, edits);
