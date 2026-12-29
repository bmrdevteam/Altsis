/**
 * 시트 초안의 모양과 검사. 화면의 frontend/src/components/sheetBook/sheetDraft.ts와 같다.
 * AI는 시트에 할 일을 차례대로 적고, 셈은 시트가 한다. 저장한 파일(xlsx)에 남지 않는 것(차트·조건부 서식)은 받지 않는다.
 */
import { NUMBER_MASK } from "../../../aiAlterPublic.js";
import { cellAddress, columnName, rangeAddress, readCell, readColumn, readRange, sizeOf } from "./address.js";
import { formulaProblem, quietOnBlank } from "./formula.js";

export const SHEET_PLACES = Object.freeze(["here", "new"]);
/** 칸의 이름을 선생님에게 말할 때(kernel/checkSection.js) */
export const SHEET_NAMES = Object.freeze({
  name: "시트 이름", title: "제목", sub: "작은 제목", columns: "열", rows: "줄", figures: "요약 칸", label: "머리글", formula: "수식",
  total: "합계 줄", total2: "둘째 합계 줄", blank: "빈 줄", rowHead: "첫 열", look: "스타일", pages: "시트", sheet: "시트", format: "서식",
});
export const SHEET_LIMITS = Object.freeze({ ops: 60, cells: 6000, text: 2000, title: 120, name: 31, checks: 6, insert: 200 });

const HEX = /^#[0-9a-fA-F]{6}$/;
/** 화면에 보이는 형식만 받는다. 색·조건이 든 형식은 표마다 다르게 보인다. */
const NUMBER_FORMAT = /^[#0,.% ymdhs:/\-"\p{L}]{1,40}$/u;
const ALIGNS = new Set(["left", "center", "right"]);
/** 가려서 보낸 값. 이 글이 칸에 들어가면 원래 값이 지워진다. */
export const hidden = (text) => [NUMBER_MASK, "[개인정보]", "[연락처]", "[이메일]"].some((mark) => text.includes(mark));

export const list = (value) => (Array.isArray(value) ? value : []);
export const line = (value, max) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
export const isFormula = (value) => typeof value === "string" && /^=./.test(value.trim());
const count = (value) => (Number.isInteger(value) && value > 0 && value <= SHEET_LIMITS.insert ? value : value === undefined ? 1 : null);
const bad = (problem) => ({ problem });

export const readValue = (raw) => {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw === "boolean") return raw;
  const text = String(raw ?? "").slice(0, SHEET_LIMITS.text);
  if (!text.trim()) return null;
  return isFormula(text) ? text.trim() : text;
};

const RANGE_WORDS = "범위를 「A2:C9」처럼 적으세요.";
const withRange = (raw, work) => {
  const range = readRange(raw?.range);
  if (!range) return bad(RANGE_WORDS);
  return sizeOf(range) > SHEET_LIMITS.cells ? bad("범위가 너무 넓습니다. 표가 있는 곳까지만 적으세요.") : work(range, rangeAddress(range));
};

const readSet = (raw) => {
  const at = readCell(raw?.at);
  const rows = list(raw?.rows).map((row) => list(row).map(readValue));
  const width = Math.max(0, ...rows.map((row) => row.length));
  if (!at || !width) return bad("at에 첫 칸, rows에 줄마다의 값을 적으세요.");
  if (rows.length * width > SHEET_LIMITS.cells) return bad("한 번에 넣는 칸이 너무 많습니다.");
  for (const [r, row] of rows.entries()) {
    for (const [c, value] of row.entries()) {
      const cell = { row: at.row + r, column: at.column + c };
      const problem = isFormula(value) && formulaProblem(value, cell);
      if (problem) return bad(`${cellAddress(cell)} ${value} : ${problem}`);
      if (hidden(String(value))) return bad(`${cellAddress(cell)}: 가려진 값은 다시 적을 수 없습니다. 그 칸은 두세요.`);
    }
  }
  return { op: "set", at: cellAddress(at), rows, ...(raw.look === "table" && { look: "table" }), ...(raw.total === true && { total: true }) };
};

const readFill = (raw) =>
  withRange(raw, (range, address) => {
    const formula = String(raw?.formula ?? "").trim();
    if (!isFormula(formula)) return bad("formula를 「=」로 시작하세요.");
    const last = { rows: range.bottom - range.top, columns: range.right - range.left };
    const problem = formulaProblem(formula, { row: range.top, column: range.left }) || formulaProblem(formula, { row: range.bottom, column: range.right }, last);
    return problem ? bad(`${address} ${formula} : ${problem}`) : { op: "fill", range: address, formula };
  });

const readFormat = (raw) =>
  withRange(raw, (_, address) => {
    const look = {
      ...(typeof raw.bold === "boolean" && { bold: raw.bold }),
      ...(ALIGNS.has(raw.align) && { align: raw.align }),
      ...(HEX.test(raw.bg) && { bg: raw.bg.toLowerCase() }),
      ...(HEX.test(raw.color) && { color: raw.color.toLowerCase() }),
      ...(typeof raw.number === "string" && NUMBER_FORMAT.test(raw.number) && { number: raw.number }),
      ...(raw.border === true && { border: true }),
      ...(raw.wrap === true && { wrap: true }),
    };
    return Object.keys(look).length ? { op: "format", range: address, ...look } : bad("바꿀 모양을 적으세요.");
  });

const readSort = (raw) =>
  withRange(raw, (range, address) => {
    const by = list(raw.by).map((key) => ({ column: readColumn(key?.column), desc: key?.desc === true }));
    if (!by.length || by.some(({ column }) => column === null || column < range.left || column > range.right)) return bad("by의 column은 범위 안의 칸 이름이어야 합니다.");
    return { op: "sort", range: address, by: by.map(({ column, desc }) => ({ column: columnName(column), ...(desc && { desc }) })) };
  });

const readDedupe = (raw) =>
  withRange(raw, (range, address) => {
    const by = list(raw.by).map(readColumn);
    if (by.some((column) => column === null || column < range.left || column > range.right)) return bad("by는 범위 안의 칸 이름이어야 합니다.");
    return { op: "dedupe", range: address, by: by.map(columnName) };
  });

const readFreeze = (raw) => {
  const [rows, columns] = [raw?.rows ?? 0, raw?.columns ?? 0];
  return [rows, columns].every((n) => Number.isInteger(n) && n >= 0 && n <= 20) ? { op: "freeze", rows, columns } : bad("rows와 columns에 고정할 줄과 칸의 수를 적으세요.");
};

const lines = (op) => (raw) => {
  const at = Number(raw?.at);
  const many = count(raw?.count);
  return Number.isInteger(at) && at > 0 && many ? { op, at, count: many } : bad("at에 줄 번호, count에 줄 수를 적으세요.");
};
const columns = (op) => (raw) => {
  const at = readColumn(raw?.at);
  const many = count(raw?.count);
  return at !== null && many ? { op, at: columnName(at), count: many } : bad("at에 칸 이름, count에 칸 수를 적으세요.");
};

export const readName = (raw) => line(raw, SHEET_LIMITS.name).replace(/[\\/?*[\]:]/g, " ").trim();
const readSheet = (raw) => {
  const name = readName(raw?.name);
  return name ? { op: "sheet", name } : bad("name에 시트 이름을 적으세요.");
};

const READERS = {
  set: readSet, fill: readFill, format: readFormat, sort: readSort, dedupe: readDedupe, freeze: readFreeze, sheet: readSheet,
  clear: (raw) => withRange(raw, (_, address) => ({ op: "clear", range: address })),
  merge: (raw) => withRange(raw, (range, address) => (sizeOf(range) > 1 ? { op: "merge", range: address } : bad("합칠 칸을 둘 이상 적으세요."))),
  insertRows: lines("insertRows"), deleteRows: lines("deleteRows"), insertColumns: columns("insertColumns"), deleteColumns: columns("deleteColumns"),
};
/** 이 명령이 빠지면 뒤 명령의 자리가 모두 어긋난다. */
const PLACING = new Set(["sheet", "insertRows", "deleteRows", "insertColumns", "deleteColumns", "sort", "dedupe"]);

/**
 * 적을 칸을 비워 둔 기록표의 평균은 처음부터 #DIV/0!로 보였다(2026-12-27 시험 서버). 빈 칸을 남긴 초안의 수식만 감싼다:
 * 값이 다 있는 표에서는 오류가 고칠 것을 알려 주므로 그대로 둔다.
 */
const calmBlanks = (ops) => {
  if (!ops.some(({ op, rows }) => op === "set" && rows.slice(1).some((row) => row.some((value) => value === null)))) return ops;
  const calm = (value) => (isFormula(value) ? quietOnBlank(value) : value);
  return ops.map((op) => (op.op === "set" ? { ...op, rows: op.rows.map((row) => row.map(calm)) } : op.op === "fill" ? { ...op, formula: calm(op.formula) } : op));
};

/**
 * AI 답 → 시트 초안
 * @returns {{ title: string, say: string, ops: object[], checks: string[], problems: string[], broken: boolean }}
 * problems: 고쳐 달라고 할 것. broken: 걸린 명령을 빼면 나머지의 자리가 어긋난다
 */
export const readSheetDraft = (raw) => {
  const asked = list(raw?.ops).slice(0, SHEET_LIMITS.ops);
  const read = asked.map((op) => ({ op, ...(Object.hasOwn(READERS, op?.op) ? { value: READERS[op.op](op) } : { value: bad("쓸 수 없는 op입니다.") }) }));
  const failed = read.filter(({ value }) => value.problem);
  return {
    title: line(raw?.title, SHEET_LIMITS.title),
    dress: typeof raw?.look === "string" ? raw.look : "",
    say: String(raw?.say ?? "").trim().slice(0, SHEET_LIMITS.text),
    ops: calmBlanks(read.filter(({ value }) => !value.problem).map(({ value }) => value)),
    checks: [...new Set(list(raw?.check).map((item) => line(item, 160)).filter(Boolean))].slice(0, SHEET_LIMITS.checks),
    problems: failed.map(({ op, value }) => `${op?.op ?? "op 없음"}: ${value.problem}`).slice(0, 8),
    broken: failed.some(({ op }) => PLACING.has(op?.op)),
  };
};

const plain = (value) => String(value).replace(/,/g, "");
const numbersIn = (text) => (plain(text).match(/\d+(?:\.\d+)?/g) || []).map((found) => String(Number(found)));

/** 요청·자료·지금 시트에 없는데 넣은 수. 한 자리 수와 위 칸에서 하나씩 이어지는 번호는 뺀다. */
export const unknownNumbers = (ops, known) => {
  const seen = new Set(numbersIn(known));
  return ops.flatMap(({ op, at: cell, rows: values, page }) => {
    if (op !== "set" && op !== "page") return [];
    const [at, rows] = page ? [page.name, [...page.rows, (page.figures ?? []).map(({ value }) => value)]] : [cell, values];
    const found = rows.flatMap((row, r) =>
      row.filter((value, c) => typeof value === "number" && Math.abs(value) > 9 && !seen.has(String(Math.abs(value))) && value !== rows[r - 1]?.[c] + 1));
    return found.length ? [{ at, numbers: [...new Set(found)].slice(0, 4) }] : [];
  });
};
