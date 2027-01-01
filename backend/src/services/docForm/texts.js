/**
 * 양식의 글 속 채울 자리: 「목적:」 뒤, 밑줄·괄호 공란, 「20  년  월  일」, 「□ 교구 □ 도서」. No DB.
 * 표의 빈 칸은 cells.js가 본다.
 */
import { cellAt, plainText } from "./tables.js";
import { cellName, isSignName } from "./cells.js";

const SP = "(?:[ \\t\\u00a0\\u3000]|&nbsp;)";
const BLOCK_EDGE = /<\/?(?:p|div|li|ul|ol|h[1-6]|table|tbody|thead|tr|td|th|blockquote)\b[^<>]*>|<br\s*\/?>|\n/gi;
const BULLET = /^(?:(?:\d{1,2}|\p{Script=Hangul})[.)]|[-*•·○◦※#ㅇ]+)\s*/u;
const BOX = "[□☐◻▢]|\\[ ?\\]";
const CHECKED_BOX = /[☑☒■✓✔]|\[[xXvV✓]\]/;

const blocksOf = (src) => {
  const blocks = [];
  let at = 0;
  const push = (end) => {
    if (end > at) blocks.push({ start: at, end, raw: src.slice(at, end), text: plainText(src.slice(at, end)) });
  };
  for (const m of src.matchAll(BLOCK_EDGE)) {
    push(m.index);
    at = m.index + m[0].length;
  }
  push(src.length);
  return blocks;
};

const bare = (text) => String(text || "").replace(BULLET, "").replace(/[:：~\s]+$/, "").trim();

/** 자리 앞의 이름: 같은 단락의 앞글, 없으면 표 칸의 이름. */
const nameBefore = (src, tables, block, pos, fallback) => {
  const before = bare(plainText(src.slice(block.start, pos)));
  if (before) return before.slice(-30).trim();
  const hit = cellAt(tables, pos);
  return (hit && cellName(hit.table, hit.cell)) || fallback;
};

const DATE_RE = new RegExp(`(?:20\\d{0,2})?(?:${SP}|_)*년(?:${SP}|_)+월(?:${SP}|_)+일`, "g");
const TIME_RE = new RegExp(`(?:${SP}|_){2,}시(?:${SP}|_)+분`, "g");
const LINE_RE = /_{3,}|[.·…]{4,}/g;
const PAREN_RE = new RegExp(`\\((?:${SP}){2,}\\)`, "g");
const UNIT_RE = new RegExp(`(?:${SP}){4,}(?=(?:원|명|개|권|부|건|시간|일간|박)(?![\\p{L}]))`, "gu");
const GAP_RE = new RegExp(`[:：](?:${SP}){2,}(?=[^\\s:：<(][^:：<\\n]{0,14}[:：])`, "g");

/** 양식에 견본으로 적어 두는 이름. 그대로 내면 결재 문서에 없는 사람이 적힌다. */
const SAMPLE_NAMES = ["홍길동", "○○○", "OOO", "ㅇㅇㅇ"];
const ISSUE_RE = new RegExp(`-(${SP}{2,})(?=\\()`, "g");
const PAREN_DAY_RE = /\((\d{4}\.\s?\d{1,2}\.\s?\d{1,2}\.?)\)/g;
const ISSUE_NAMES = new Set(["시행", "문서번호", "기안일", "작성일", "시행일"]);

/** 견본 이름과, 시행 줄의 빈 번호·견본 날짜(「햇살학교-2026-   (2026.09.01.)」). */
const sampleSlots = (src, tables, block) => {
  const found = [];
  const add = (start, end, kind, name) => found.push({ kind, label: name, name, raw: src.slice(start, end), start, end, optional: true });
  for (const sample of SAMPLE_NAMES) {
    for (let at = block.raw.indexOf(sample); at >= 0; at = block.raw.indexOf(sample, at + sample.length)) {
      add(block.start + at, block.start + at + sample.length, "person", nameBefore(src, tables, block, block.start + at, "이름"));
    }
  }
  const hit = cellAt(tables, block.start);
  const row = hit ? cellName(hit.table, hit.cell) : "";
  if (!ISSUE_NAMES.has(row.replace(/\s+/g, ""))) return found;
  for (const m of block.raw.matchAll(ISSUE_RE)) add(block.start + m.index + 1, block.start + m.index + 1 + m[1].length, "number", `${row} 번호`);
  for (const m of block.raw.matchAll(PAREN_DAY_RE)) add(block.start + m.index + 1, block.start + m.index + 1 + m[1].length, "day", row.endsWith("일") ? row : `${row}일`);
  return found;
};

const skipLead = (text) => text.match(new RegExp(`^(?:${SP})*`))[0].length;

const inlineSlots = (src, tables, block) => {
  const found = [];
  const add = (start, end, kind, fallback, more = {}) => {
    const name = nameBefore(src, tables, block, start, fallback);
    if (isSignName(name)) return;
    found.push({ kind, label: name, name, raw: src.slice(start, end), start, end, ...more });
  };
  for (const m of block.raw.matchAll(DATE_RE)) {
    const start = block.start + m.index + skipLead(m[0]);
    const tail = /[~～]\s*$|부터\s*$/.test(plainText(block.raw.slice(0, m.index)));
    add(start, block.start + m.index + m[0].length, "date", "날짜");
    if (tail) {
      const last = found[found.length - 1];
      const first = found.find((one) => one !== last && one.kind === "date");
      const cell = cellAt(tables, start);
      const base = first?.name || (cell && cellName(cell.table, cell.cell)) || "기간";
      if (last) Object.assign(last, { name: `${base} 끝`, label: `${base} 끝` });
    }
  }
  for (const m of block.raw.matchAll(TIME_RE)) add(block.start + m.index + skipLead(m[0]), block.start + m.index + m[0].length, "time", "시각");
  for (const m of block.raw.matchAll(LINE_RE)) add(block.start + m.index, block.start + m.index + m[0].length, "line", "빈칸");
  for (const m of block.raw.matchAll(PAREN_RE)) add(block.start + m.index + 1, block.start + m.index + m[0].length - 1, "line", "빈칸");
  for (const m of block.raw.matchAll(UNIT_RE)) add(block.start + m.index, block.start + m.index + m[0].length, "line", "빈칸", { pad: " " });
  for (const m of block.raw.matchAll(GAP_RE)) add(block.start + m.index + 1, block.start + m.index + m[0].length, "label", "빈칸", { pad: "  ", lead: " " });
  return found;
};

/** 다음 단락이 이 이름표의 내용(표·목록)인가: 그러면 빈 자리가 아니라 소제목이다. */
const leadsList = (src, blocks, index, tables) => {
  const here = blocks[index];
  const next = blocks[index + 1];
  if (!next || next.text.startsWith("#")) return false;
  const between = src.slice(here.end, next.start);
  if (/<(?:ul|ol|table)\b/i.test(between) && !/<\/t[dh]>/i.test(between)) return true;
  if (tables.some((table) => table.kind === "md" && next.start >= table.start && next.start < table.end)) return true;
  const kindOf = (text) => (text.match(BULLET)?.[0] || "").trim().replace(/\d+/, "1").replace(/^\p{Script=Hangul}/u, "가");
  const mine = kindOf(here.text);
  const theirs = kindOf(next.text);
  return Boolean(theirs) && theirs !== mine && !/<\/t[dh]>/i.test(between);
};

const labelSlot = (src, tables, blocks, index) => {
  const block = blocks[index];
  if (!/[:：]$/.test(block.text)) return null;
  const inRow = cellAt(tables, block.start);
  // 표의 줄 머리 「제목:」은 옆 칸이 자리다. 글이 이것뿐인 칸은 자리로 보지 않는다.
  if (inRow && plainText(inRow.cell.raw) === block.text && uniqueLine(inRow) > 1) return null;
  const label = bare(block.text);
  if (!label || label.length > 20 || label.includes(":") || label.includes("|") || isSignName(label)) return null;
  if (leadsList(src, blocks, index, tables)) return null;
  const colon = Math.max(block.raw.lastIndexOf(":"), block.raw.lastIndexOf("："));
  const after = block.raw.slice(colon + 1);
  const at = /<\/(?:strong|b)>/i.test(after) ? block.end : block.start + colon + 1;
  return { kind: "label", label, name: label, raw: "", start: at, end: at, lead: " " };
};
const uniqueLine = ({ table, cell }) => new Set(table.grid[cell.row].filter(Boolean)).size;

const optionText = (src, from, to) => plainText(src.slice(from, to)).replace(/[,，/·]+$/, "").trim().slice(0, 40);

/** 고르는 칸 묶음 하나. 글이 네모 앞에 있는 꼴(「교구 □」)도 읽는다. */
const checkSlot = (src, tables, block, area) => {
  const boxes = [...src.slice(area.start, area.end).matchAll(new RegExp(BOX, "g"))].map((m) => ({ start: area.start + m.index, end: area.start + m.index + m[0].length, raw: m[0] }));
  const after = boxes.map((box, i) => optionText(src, box.end, boxes[i + 1]?.start ?? area.end));
  const before = boxes.map((box, i) => optionText(src, i ? boxes[i - 1].end : area.start, box.start));
  const trailing = !after[after.length - 1] && before.every(Boolean);
  const options = trailing ? before : after;
  if (options.some((one) => !one)) return null;
  const lead = trailing ? "" : bare(plainText(src.slice(block.start, boxes[0].start))).slice(-30);
  const hit = cellAt(tables, area.start);
  const name = lead || (hit && cellName(hit.table, hit.cell)) || "고르기";
  return { kind: "check", label: name, name, options, boxes, raw: src.slice(boxes[0].start, boxes[boxes.length - 1].end), start: boxes[0].start, end: boxes[boxes.length - 1].end };
};

/**
 * 고르는 칸(□)들. 공문은 「□ 사업 개요」처럼 네모를 제목 머리로도 쓰므로, 표 칸 안에서 모든 줄이 네모로 시작하거나
 * 한 줄에 네모가 둘 이상일 때만 고르는 칸으로 본다.
 */
const checkSlots = (src, tables, blocks) => {
  const found = [];
  const seen = new Set();
  const has = (text) => new RegExp(BOX).test(text);
  const count = (text) => (text.match(new RegExp(BOX, "g")) || []).length;
  for (const block of blocks) {
    if (!has(block.raw) || CHECKED_BOX.test(block.raw)) continue;
    const hit = cellAt(tables, block.start);
    const cell = hit?.cell;
    if (cell && !cell.nested) {
      if (seen.has(cell)) continue;
      const own = blocks.filter((one) => one.start >= cell.start && one.end <= cell.end && one.text);
      const from = own.findIndex((one) => has(one.raw));
      if (own.slice(from).every((one) => has(one.raw))) {
        seen.add(cell);
        const slot = checkSlot(src, tables, own[from], { start: own[from].start, end: cell.end });
        if (slot) found.push(slot);
        continue;
      }
    }
    if (count(block.raw) < 2) continue;
    const slot = checkSlot(src, tables, block, block);
    if (slot) found.push(slot);
  }
  return found;
};

/** 제목만 있고 아래가 빈 구역(마크다운 「## 목표」): 제목 바로 아래가 자리다. */
const sectionSlots = (src) => {
  const lines = [];
  let at = 0;
  for (const text of src.split("\n")) {
    lines.push({ text, end: at + text.length, level: text.match(/^(#{1,6})\s+\S/)?.[1].length || 0 });
    at += text.length + 1;
  }
  const said = lines.filter((line) => line.text.trim());
  return said.flatMap((line, i) => {
    const next = said[i + 1];
    if (!line.level || (next && (!next.level || next.level > line.level)) || said.length < 2) return [];
    const name = bare(plainText(line.text.replace(/^#+/, ""))).slice(0, 40);
    return [{ kind: "section", label: name, name, raw: "", start: line.end, end: line.end, lead: "\n\n" }];
  });
};

/** 글 속 자리들(표의 빈 칸 빼고). */
export const textSlots = (src, tables) => {
  const blocks = blocksOf(src).filter((block) => block.text || /&nbsp;/.test(block.raw));
  const found = [...checkSlots(src, tables, blocks), ...sectionSlots(src)];
  blocks.forEach((block, index) => {
    if (!block.text) return;
    found.push(...sampleSlots(src, tables, block), ...inlineSlots(src, tables, block));
    const label = labelSlot(src, tables, blocks, index);
    if (label) found.push(label);
  });
  return found;
};
