/**
 * 견본 스타일로 만드는 시트의 모양과 검사. AI는 제목·요약 칸·열·줄만 적고, 자리와 색은 화면이 정한다
 * (frontend/src/components/sheetBook/sheetPage.ts). 답은 다른 초안처럼 시트에 할 일(ops)로 바꿔 준다.
 */
import { hidden, isFormula, line, list, readName, readValue, SHEET_LIMITS } from "./contract.js";
import { countedTwice, sameEveryRow, unpricedRows } from "./calc.js";
import { blanksAsZero, calmFormula, placeFormula, placeOf } from "./pageFormula.js";

export const PAGE_LIMITS = Object.freeze({ pages: 6, columns: 40, rows: 300, blank: 100, figures: 4, label: 40, sub: 120 });
const KINDS = new Set(["text", "center", "number", "percent", "money"]);
const NUMERIC = new Set(["number", "percent", "money"]);
/** 합계 줄에 흔히 쓰는 셈. 나머지는 수식으로 적는다 */
const TOTALS = { sum: "SUM", average: "AVERAGE", count: "COUNTA", max: "MAX", min: "MIN" };
/** 이름 없는 합계 줄의 이름. 셈이 모두 같을 때만 그 셈의 이름이다 */
const TOTAL_NAMES = { SUM: "합계", AVERAGE: "평균", COUNTA: "개수", MAX: "최댓값", MIN: "최솟값" };
const totalName = (columns) => {
  const used = new Set(columns.map(({ total }) => total).filter(Boolean).map((total) => Object.keys(TOTAL_NAMES).find((name) => String(total).startsWith(`=${name}(`))));
  return used.size === 1 ? TOTAL_NAMES[[...used][0]] ?? "전체" : "전체";
};
const NUMBER = /^-?\d[\d,]*(?:\.\d+)?$/;

/** 수 칸에 글로 적은 수(「1,200」「40%」)는 수로 */
const typed = (value, kind) => {
  if (typeof value !== "string" || !NUMERIC.has(kind)) return value;
  const percent = value.trim().endsWith("%");
  const text = value.trim().replace(/%$/, "");
  if (!NUMBER.test(text)) return value;
  const number = Number(text.replace(/,/g, ""));
  return percent ? number / 100 : number;
};

const readColumns = (raw) => {
  const seen = new Set();
  return list(raw)
    .slice(0, PAGE_LIMITS.columns)
    .map((column) => ({
      label: line(column?.label ?? column, PAGE_LIMITS.label).replace(/[[\]]/g, ""),
      kind: KINDS.has(column?.kind) ? column.kind : "text",
      formula: isFormula(column?.formula) ? column.formula.trim() : null,
      total: Object.hasOwn(TOTALS, column?.total) ? `=${TOTALS[column.total]}([${column.label}])` : typeof column?.total === "string" ? column.total.trim().slice(0, 200) : null,
    }))
    .filter(({ label }) => label && !seen.has(label) && seen.add(label));
};

/** 자리를 정하기 전의 쪽 */
const readPage = (raw) => {
  const columns = readColumns(raw?.columns);
  const rows = list(raw?.rows).slice(0, PAGE_LIMITS.rows).map((row) => columns.map(({ kind }, c) => typed(readValue(list(row)[c]), kind)));
  const blank = Number.isInteger(raw?.blank) ? Math.min(Math.max(raw.blank, 0), PAGE_LIMITS.blank) : 0;
  const figures = list(raw?.figures)
    .slice(0, Math.min(PAGE_LIMITS.figures, columns.length))
    .map((figure) => ({ label: line(figure?.label, PAGE_LIMITS.label), kind: KINDS.has(figure?.kind) ? figure.kind : "number", value: typed(readValue(figure?.value), figure?.kind) }))
    .filter(({ label }) => label);
  const title = line(raw?.title, SHEET_LIMITS.title);
  return {
    name: readName(raw?.name) || readName(title),
    title, sub: line(raw?.sub, PAGE_LIMITS.sub),
    columns, figures, rowHead: raw?.rowHead === true,
    rows: [...rows, ...Array.from({ length: blank || (rows.length ? 0 : 1) }, () => columns.map(() => null))],
    open: !!blank || !rows.length || rows.some((row) => row.some((value, c) => value === null && !columns[c].formula)),
  };
};

const uniqueName = (name, used) => {
  for (let n = 1; ; n += 1) {
    const tail = n > 1 ? ` ${n}` : "";
    const next = `${name.slice(0, SHEET_LIMITS.name - tail.length)}${tail}`;
    if (!used.has(next.toLowerCase())) return used.add(next.toLowerCase()) && next;
  }
};

/** 쪽의 수식을 주소로 바꾸고 걸린 것을 모은다 */
const placePage = (page, tables, problems) => {
  const { name, title, sub, columns, figures, rows, open, rowHead } = page;
  const { place } = tables.get(name);
  const put = (value, what, at) => {
    if (hidden(String(value ?? ""))) return problems.push(`「${name}」 ${what}: 가려진 값은 다시 적을 수 없습니다. 비워 두세요.`) && null;
    if (!isFormula(value)) return value;
    const { formula, upTo, problem } = placeFormula(value, { tables, own: name, ...at });
    if (problem) return problems.push(`「${name}」 ${what} ${value} : ${problem}`) && null;
    return open ? calmFormula(formula, upTo, at.row) : formula;
  };
  const totals = columns.map(({ label, total }, c) => (total ? put(total, `${label} 합계`, { cellRow: place.last + 1, column: place.left + c }) : null));
  const unnamed = totals.findIndex((value) => value !== null) > 0 && totals[0] === null;
  return {
    name, title, sub,
    ...(figures.length && { figures: figures.map(({ value, ...figure }) => ({ ...figure, value: put(value, `요약 「${figure.label}」`, { cellRow: place.head - 2, column: place.left }) })) }),
    columns: columns.map(({ label, kind }) => ({ label, kind })),
    rows: rows.map((row, r) => blanksAsZero(row.map((value, c) => put(value ?? columns[c].formula, columns[c].label, { row: place.first + r, column: place.left + c })), { row: place.first + r, left: place.left })),
    ...(totals.some((value) => value !== null) && { total: unnamed ? [totalName(columns), ...totals.slice(1)] : totals }),
    ...(rowHead && { rowHead }),
  };
};

/**
 * AI 답 → 시트 초안. readSheetDraft와 같은 꼴이고 look은 고른 스타일 이름이다.
 * @param {object} raw
 * @param {{ place: "here"|"new", names: string[] }} where names: 이미 있는 시트의 이름(지금 비어 있는 시트는 뺀다)
 */
export const readSheetPages = (raw, { place, names }) => {
  const used = new Set(names.map((name) => name.toLowerCase()));
  const pages = list(raw?.pages).slice(0, PAGE_LIMITS.pages).map(readPage).filter(({ columns, name }) => columns.length && name)
    .map((page) => ({ ...page, name: uniqueName(page.name, used) }));
  const tables = new Map(pages.map(({ name, columns, figures, rows }) =>
    [name, { labels: columns.map(({ label }) => label), place: placeOf({ figures: figures.length > 0, rowCount: rows.length }) }]));
  const problems = [];
  const placed = pages.map((page) => placePage(page, tables, problems));
  return {
    title: line(raw?.title, SHEET_LIMITS.title) || placed[0]?.title || "",
    dress: typeof raw?.look === "string" ? raw.look : "",
    say: String(raw?.say ?? "").trim().slice(0, SHEET_LIMITS.text),
    ops: placed.flatMap((page, at) => [{ op: at || place === "new" ? "sheet" : "rename", name: page.name }, { op: "page", page }]),
    checks: [...new Set(list(raw?.check).map((item) => line(item, 160)).filter(Boolean))].slice(0, SHEET_LIMITS.checks),
    problems: [...new Set([...problems, ...unpricedRows(placed), ...sameEveryRow(placed), ...countedTwice(placed)])].slice(0, 8),
    broken: false,
  };
};
