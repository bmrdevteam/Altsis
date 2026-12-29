/**
 * 꾸민 표를 틀로 읽고, 같은 틀에 새 줄을 쓴다(services/docDesign). 바탕색·줄·너비·칸 합치기는 원문의 칸을 그대로 되쓴다. No DB.
 * 줄이 늘면 번갈아 칠한 차례를 이어 가고, 합계처럼 끝에만 있는 줄은 끝에 둔다.
 */
import { readTables } from "../docForm/tables.js";
import { lineShape, lineText, writeLine } from "./inline.js";

const TAG = /<(\/?)(li|p|h[1-6])\b[^<>]*>/gi;
const CELL_BREAK = /<br\s*\/?>|\n/i;

/**
 * 칸 안의 글 줄(p·h1~h6, 목록이면 감싼 li까지)의 자리. 태그를 한 번만 훑는다.
 * @returns {{ start: number, bodyStart: number, bodyEnd: number, end: number }[]}
 */
const linesIn = (inner) => {
  const tags = [...inner.matchAll(TAG)].map((tag) => ({ closing: Boolean(tag[1]), name: tag[2].toLowerCase(), start: tag.index, end: tag.index + tag[0].length }));
  const beside = (from, to) => !inner.slice(from, to).trim();
  const lines = [];
  tags.forEach((tag, i) => {
    const [before, close, after] = [tags[i - 1], tags[i + 1], tags[i + 2]];
    if (tag.name === "li" || tag.closing || !close?.closing || close.name !== tag.name) return;
    const inItem = before?.name === "li" && !before.closing && beside(before.end, tag.start) && after?.name === "li" && after.closing && beside(close.end, after.start);
    lines.push({ start: inItem ? before.start : tag.start, bodyStart: tag.end, bodyEnd: close.start, end: inItem ? after.end : close.end });
  });
  return lines;
};

/** 칸 안을 글 줄과 그 사이의 원문으로. 빈 문단은 간격이라 원문으로 두되, 온통 빈 칸이면 첫 문단이 글 자리다. */
const readParts = (inner) => {
  const lines = linesIn(inner);
  if (!lines.length) return [{ open: "", close: "", shape: lineShape(inner, false) }];
  const parts = [];
  let from = 0;
  for (const { start, bodyStart, bodyEnd, end } of lines) {
    if (start > from) parts.push({ raw: inner.slice(from, start) });
    parts.push({ open: inner.slice(start, bodyStart), close: inner.slice(bodyEnd, end), shape: lineShape(inner.slice(bodyStart, bodyEnd), false), whole: inner.slice(start, end) });
    from = end;
  }
  if (from < inner.length) parts.push({ raw: inner.slice(from) });
  let taken = parts.some(({ shape }) => shape?.body.length);
  return parts.map((part) => {
    if (!part.shape || part.shape.body.length) return part;
    if (taken) return { raw: part.whole };
    taken = true;
    return part;
  });
};

const readCell = ({ open, raw, nested }) => {
  const parts = nested ? [{ raw }] : readParts(raw);
  return { open: open.text, raw, parts, text: parts.filter(({ shape }) => shape).map(({ shape }) => lineText(shape).replace(/\n/g, "<br>")).join("<br>") };
};

const css = (open, name) => new RegExp(`(?:^|[;"\\s])${name}\\s*:\\s*([^;"]+)`, "i").exec(open)?.[1].trim() ?? "";
const lookOf = (cells) => cells.map(({ open }) => [css(open, "background-color"), css(open, "border-color"), css(open, "border-style"), /colspan="(\d+)"/i.exec(open)?.[1]].join()).join("|");

const MAX_STRIPES = 3;
/** 머리나 끝으로 볼 줄 수의 한도 */
const MAX_EDGE = 3;
const upTo = (count) => Array.from({ length: count + 1 }, (_, i) => i);
/** 줄 차례: 머리 줄 수(head), 되풀이하는 줄 수(stripes), 끝에만 있는 줄 수(tail). 가장 적은 말로 설명되는 것을 고른다. */
const rhythmOf = (looks) => {
  const count = looks.length;
  const all = upTo(MAX_STRIPES - 1).flatMap((more) => upTo(MAX_EDGE).flatMap((head) => upTo(MAX_EDGE).map((tail) => ({ head, stripes: more + 1, tail }))));
  const explains = ({ head, stripes, tail }) =>
    head + stripes + tail <= count && looks.slice(head, count - tail).every((look, i, body) => i < stripes || look === body[i - stripes]);
  const cost = ({ head, stripes, tail }) => (head + tail + stripes) * 100 + tail * 10 + Math.abs(head - 1);
  const [best] = all.filter(explains).sort((a, b) => cost(a) - cost(b));
  return best ?? { head: 0, stripes: 1, tail: 0 };
};

/** @returns 표가 아니거나 읽지 못하면 null */
export const readTable = (raw) => {
  const table = readTables(raw).find(({ kind, start }) => kind === "html" && raw.slice(0, start).trim() === "");
  if (!table) return null;
  const rows = table.rows.map((row) => ({
    open: raw.slice(row.start, row.cells[0]?.open.start ?? row.end),
    cells: row.cells.map(readCell),
  }));
  if (rows.some(({ cells }) => !cells.length)) return null;
  const looks = rows.map(({ cells }) => lookOf(cells));
  const cols = Math.max(...rows.map(({ cells }) => cells.length));
  const rhythm = rhythmOf(looks);
  return {
    before: raw.slice(0, table.rows[0].start),
    after: raw.slice(table.rows[table.rows.length - 1].end),
    rows,
    cols,
    rhythm,
    headed: rows.length > 1 && rhythm.head > 0 && cols > 1 && rows[0].cells.length === cols && rows[0].cells.every(({ text }) => text),
  };
};

const bar = (text) => text.replace(/\\?\|/g, "\\|");
/** 모델에게 보일 표. 머리 줄이 있는 표만 그 아래에 줄을 긋는다. */
export const tableText = ({ rows, headed }) => {
  const lines = rows.map(({ cells }) => `| ${cells.map(({ text }) => bar(text)).join(" | ")} |`);
  if (headed) lines.splice(1, 0, `|${" --- |".repeat(rows[0].cells.length)}`);
  return lines.join("\n");
};

const RULE = /^\|(?:\s*:?-{2,}:?\s*\|)+$/;
/** 마크다운 표의 줄들. ruled는 첫 줄 아래에 선이 있었는가 */
export const readRows = (text) => {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const split = (line) => line.replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, "|").trim());
  return { rows: lines.filter((line) => !RULE.test(line)).map(split), ruled: RULE.test(lines[1] ?? "") };
};

const HEAD_LINE = /^#{1,6}\s+/;
const writeCell = (cell, text) => {
  if (text === cell.text) return cell.raw;
  const lines = text.split(CELL_BREAK).map((line) => line.trim());
  const spots = cell.parts.filter(({ shape }) => shape);
  if (!spots.length) return cell.raw;
  // 제목 줄은 상자의 제목 자리에 쓴다. 그 앞의 작은 줄을 쓰지 않았으면 그 자리는 뺀다.
  const [said, spot] = [lines.findIndex((line) => HEAD_LINE.test(line)), spots.findIndex(({ open }) => /<h[1-6]\b/i.test(open))];
  if (said >= 0 && said < spot) lines.splice(said, 0, ...Array(spot - said).fill(null));
  const put = ({ open, close, shape }, line) => (line === null ? "" : `${open}${line === "" ? "" : writeLine(shape, line.replace(HEAD_LINE, ""))}${close}`);
  return cell.parts
    .map((part) => {
      if (!part.shape) return part.raw;
      const at = spots.indexOf(part);
      if (at < spots.length - 1) return at < lines.length ? put(part, lines[at]) : "";
      // 글 자리보다 줄이 많으면 마지막 자리의 꼴을 되풀이한다. 자리가 하나뿐인 맨글 칸은 줄만 바꾼다.
      return part.open ? lines.slice(at).map((line) => put(part, line)).join("") : put(part, lines.slice(at).join("\n"));
    })
    .join("");
};

const withAttr = (open, name, value) => open.replace(new RegExp(`\\s${name}="[^"]*"`, "i"), value ? ` ${name}="${value}"` : "");
const mostCommon = (numbers) => [...numbers].sort((a, b) => numbers.filter((n) => n === b).length - numbers.filter((n) => n === a).length)[0];

/** 새 줄마다 본보기로 삼을 원래 줄의 번호 */
const modelRows = ({ rows, rhythm: { stripes, tail } }, next) => {
  const ends = next.length >= rows.length || next[next.length - 1]?.length === rows[rows.length - 1].cells.length ? tail : 0;
  const bodyEnd = rows.length - tail;
  return next.map((_, i) => {
    const fromEnd = next.length - i;
    if (fromEnd <= ends) return { at: rows.length - fromEnd };
    return i < bodyEnd ? { at: i } : { at: bodyEnd - stripes + ((i - bodyEnd) % stripes), added: true };
  });
};

const GENERIC_HEAD = new Set(["항목", "내용", "구분", "값", "이름", "설명"]);

/**
 * 같은 틀에 새 줄을 쓴다.
 * @param {NonNullable<ReturnType<typeof readTable>>} shape
 * @param {{ rows: string[][], ruled: boolean }} table
 */
export const writeTable = (shape, { rows, ruled }) => {
  // 머리 줄이 없는 표에 모델이 「항목 | 내용」 머리를 지어 붙인 것은 뺀다.
  const next = !shape.headed && ruled && rows.length > 1 && rows[0].every((cell) => GENERIC_HEAD.has(cell)) ? rows.slice(1) : rows;
  const models = modelRows(shape, next);
  const full = next.filter((_, i) => shape.rows[models[i].at].cells.length === shape.cols).map((row) => row.length);
  const cols = full.length ? (shape.headed ? full[0] : mostCommon(full)) : shape.cols;
  const recut = cols !== shape.cols;

  const lines = next.map((row, i) => {
    const { at, added } = models[i];
    const model = shape.rows[at];
    const wide = model.cells.length < shape.cols;
    const size = wide ? model.cells.length : cols;
    const texts = row.length > size ? [...row.slice(0, size - 1), row.slice(size - 1).join(" | ")] : row;
    const cells = Array.from({ length: size }, (_unused, col) => {
      const cell = model.cells[Math.min(col, model.cells.length - 1)];
      const span = recut && (wide ? (size === 1 ? String(cols) : null) : "1");
      const trimmed = recut ? withAttr(cell.open, "colwidth", "") : cell.open;
      const spanned = span ? withAttr(trimmed, "colspan", span) : trimmed;
      return `${added ? withAttr(spanned, "rowspan", "1") : spanned}${writeCell(cell, texts[col] ?? "")}${/^<th/i.test(cell.open) ? "</th>" : "</td>"}`;
    });
    return `${model.open}${cells.join("")}</tr>`;
  });
  // 열이 달라지면 앞 표의 열 너비는 맞지 않는다.
  const before = recut ? withAttr(shape.before.replace(/<colgroup>[\s\S]*?<\/colgroup>/i, ""), "style", "") : shape.before;
  return `${before}${lines.join("")}${shape.after}`;
};
