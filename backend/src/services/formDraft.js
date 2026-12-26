/**
 * 관리자 양식(Form) Alter 스킬 — 파서·정규화·데이터 카탈로그
 */

import { expandCell } from "./formDraftCells.js";

export const FORM_DRAFT_TYPE_LABELS = {
  timetable: "시간표",
  syllabus: "강의계획서",
  print: "출력",
};

export const FORM_DRAFT_FORM_TYPES = new Set(["timetable", "syllabus", "print"]);

export const FORM_DRAFT_BLOCK_TYPES = new Set([
  "paragraph",
  "table",
  "divider",
  "chart",
]);

/** 그래프 블록 설정값 (frontend editor/types ChartBlockData 와 같은 값) */
export const FORM_DRAFT_CHART_TYPES = new Set([
  "bar",
  "barHorizontal",
  "barStacked",
  "line",
  "area",
  "pie",
  "donut",
  "radar",
]);
const CHART_AGGREGATES = new Set(["avg", "sum", "max", "min", "count"]);
const CHART_SORTS = new Set(["original", "label", "valueDesc", "valueAsc"]);
const CHART_PALETTES = new Set(["default", "blue", "gray"]);
const CHART_HEIGHTS = new Set(["small", "medium", "large"]);
const CHART_VALUE_LABELS = new Set(["none", "auto", "all"]);
const CHART_WIDTHS = [25, 30, 40, 50, 60, 70, 75, 100];
export const FORM_DRAFT_CHART_MAX_SERIES = 4;

export const FORM_DRAFT_CELL_TYPES = new Set([
  "paragraph",
  "data",
  "time",
  "timeRange",
  "checkbox",
  "input",
  "select",
]);

export const FORM_DRAFT_OPS = new Set([
  "updateCell",
  "setDataText",
  "updateBlockData",
  "addRow",
  "addColumn",
  "addBlock",
  "removeBlock",
]);

export const FORM_DRAFT_FILTER_OPS = new Set([
  "===",
  "!==",
  "empty",
  "notEmpty",
]);

export const FORM_DRAFT_MAX_ROWS = 24;
export const FORM_DRAFT_MAX_COLS = 10;
export const FORM_DRAFT_MAX_BLOCKS = 20;
export const FORM_DRAFT_MAX_OPS = 80;
export const FORM_DRAFT_TEXT_CHARS = 2000;
export const FORM_DRAFT_TITLE_CHARS = 120;

const FONT_WEIGHTS = new Set([400, 500, 600, 700]);
const ALIGN_VALUES = new Set(["left", "center", "right"]);
const BORDER_STYLES = new Set(["solid", "none", "dashed", "dotted"]);
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const RGB_COLOR_RE =
  /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/i;

const newId = (prefix = "b") =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

/**
 * 채팅 요청 말로 양식 종류를 짐작한다. 모르면 null.
 * 형태 없이 오면 시간표로 정해져, "방사형 그래프로 국영수사과 성적을 뽑는 양식"이 그래프 없이
 * 표만 있는 시간표 초안이 되었다(2026-12-10 사용 테스트). 그래프는 출력 양식에서만 쓸 수 있다.
 */
const CHART_WORD_RE = /(그래프|차트|방사형|막대|꺾은선|도넛|원\s*그래프)/;
export const inferFormDraftType = (request) => {
  const text = String(request || "");
  if (/(강의\s*계획서|수업\s*계획서)/.test(text)) return "syllabus";
  if (/시간표/.test(text) && !CHART_WORD_RE.test(text)) return "timetable";
  if (CHART_WORD_RE.test(text) || /(출력|성적|통지표|생활\s*기록|기록부|평가\s*결과|증명서|확인서|명렬표|명단)/.test(text)) {
    return "print";
  }
  return null;
};

export const resolveFormDraftType = (raw) => {
  const t = String(raw || "").trim();
  return FORM_DRAFT_FORM_TYPES.has(t) ? t : "timetable";
};

const clip = (value, max) => {
  const s = String(value ?? "").trim();
  if (s.length <= max) return s;
  return s.slice(0, max);
};

const looksUnsafeCss = (value) =>
  /url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:|<|>/i.test(
    String(value || "")
  );

const normalizeColor = (raw) => {
  const s = String(raw ?? "").trim();
  if (!s || looksUnsafeCss(s)) return undefined;
  if (HEX_COLOR_RE.test(s)) return s.toLowerCase();
  const m = s.match(RGB_COLOR_RE);
  if (!m) return undefined;
  const r = Number(m[1]);
  const g = Number(m[2]);
  const b = Number(m[3]);
  if ([r, g, b].some((n) => n > 255)) return undefined;
  if (m[4] != null) {
    const a = Number(m[4]);
    if (!Number.isFinite(a) || a < 0 || a > 1) return undefined;
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `rgb(${r}, ${g}, ${b})`;
};

const normalizeFontSize = (raw) => {
  const s = String(raw ?? "").trim();
  const m = s.match(/^(\d{1,2})px$/i);
  if (!m) return undefined;
  const n = Number(m[1]);
  if (n < 10 || n > 36) return undefined;
  return `${n}px`;
};

/** 에디터가 쓰는 셀 스타일만 통과. url()/임의 CSS는 버린다. */
const assignCellStyle = (target, raw, { allowUnsetHeader = false } = {}) => {
  if (!raw || typeof raw !== "object" || !target) return target;
  const bg = normalizeColor(raw.backgroundColor);
  if (bg) target.backgroundColor = bg;
  const fs = normalizeFontSize(raw.fontSize);
  if (fs) target.fontSize = fs;
  const fw = Number(raw.fontWeight);
  if (FONT_WEIGHTS.has(fw)) target.fontWeight = fw;
  const alignRaw = raw.align || raw.textAlign;
  if (ALIGN_VALUES.has(alignRaw)) {
    target.align = alignRaw;
    target.textAlign = alignRaw;
  }
  if (raw.isHeader === true) target.isHeader = true;
  else if (allowUnsetHeader && raw.isHeader === false) target.isHeader = false;
  if (raw.borderWidth != null) {
    const bw = Number(raw.borderWidth);
    if (Number.isFinite(bw) && bw >= 0 && bw <= 8) {
      target.borderWidth = Math.floor(bw);
    }
  }
  const bc = normalizeColor(raw.borderColor);
  if (bc) target.borderColor = bc;
  const bs = String(raw.borderStyle || "").trim();
  if (BORDER_STYLES.has(bs)) target.borderStyle = bs;
  return target;
};

const unwrapOuterMarkdownFence = (text) => {
  const t = String(text || "").trim();
  const m = t.match(/^```(?:json|markdown|md)?\s*\r?\n([\s\S]*?)\r?\n```\s*$/i);
  return m ? m[1].trim() : t;
};

export const parseFormDraftResponse = (text) => {
  let raw = unwrapOuterMarkdownFence(text);
  if (!raw) return null;

  const marker = raw.match(/<<<JSON>>>\s*([\s\S]*?)\s*(?:<<<END>>>|$)/i);
  if (marker) raw = marker[1].trim();
  else {
    const fence = raw.match(/```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```/i);
    if (fence) raw = fence[1].trim();
  }

  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
};

const compactCell = (cell) => {
  if (!cell || typeof cell !== "object") return null;
  const type = FORM_DRAFT_CELL_TYPES.has(cell.type)
    ? cell.type
    : "paragraph";
  const out = {
    id: String(cell.id || ""),
    type,
  };
  if (cell.name) out.name = String(cell.name);
  const text = cell.data?.text ?? cell.text;
  if (text != null && String(text)) {
    out.text = clip(text, FORM_DRAFT_TEXT_CHARS);
  }
  if (Array.isArray(cell.dataText) && cell.dataText.length) {
    out.dataText = cell.dataText;
  }
  if (cell.timeRangeStart) out.timeRangeStart = String(cell.timeRangeStart);
  if (cell.timeRangeEnd) out.timeRangeEnd = String(cell.timeRangeEnd);
  if (cell.timeRangeDisplayText) {
    out.timeRangeDisplayText = String(cell.timeRangeDisplayText);
  }
  if (cell.required) out.required = true;
  if (Array.isArray(cell.options) && cell.options.length) {
    out.options = cell.options;
  }
  if (cell.placeholder) out.placeholder = String(cell.placeholder);
  assignCellStyle(out, cell);
  return out;
};

/**
 * 다듬기(refine)용 양식 스냅샷. 큰 양식(블록 수십 개·표 수백 칸)은 앞 20블록만 보이거나 JSON이 잘려
 * 고칠 블록(아래쪽 서명 줄, 6번 표 등)이 모델에게 아예 보이지 않았다(#725: "생성 가능한 양식 블록이 없습니다" 반복).
 * 다 들어가면 그대로 주고, 넘치면 모든 블록의 목차(id·종류·크기·첫 글)를 주고 요청 말과 맞는 블록부터
 * 자세히(셀 전체) 채운다. 그래서 모델은 어느 블록이든 id를 알고, 고칠 블록은 셀 단위로 본다.
 */
const blockText = (block) => {
  const data = block?.data || {};
  if (block?.type !== "table") return String(data.text || "");
  const cells = [];
  for (const row of Array.isArray(data.table) ? data.table : []) {
    for (const cell of Array.isArray(row) ? row : []) {
      const text = cell?.data?.text ?? cell?.text;
      if (text) cells.push(String(text));
      if (cell?.name) cells.push(String(cell.name));
    }
  }
  return cells.join(" ");
};
const squashText = (text) => String(text || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, "").toLowerCase();
/** 요청 말의 낱말(조사 떼고 2자 이상)과 블록 글이 겹치는 정도. */
const requestTerms = (request) => {
  const words = String(request || "")
    .replace(/[`'"「」『』()\[\]{}<>~→:,.!?·•\-]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/(을|를|이|가|은|는|의|에|에서|으로|로|과|와|도|만|까지|부터)$/, ""))
    .filter((w) => w.length >= 2);
  return [...new Set(words.map((w) => w.toLowerCase()))];
};
const outlineBlock = (block, index) => {
  const compact = { id: String(block?.id || ""), type: String(block?.type || "paragraph"), index };
  if (block?.type === "table") {
    const table = Array.isArray(block?.data?.table) ? block.data.table : [];
    compact.rows = table.length;
    compact.cols = table[0]?.length || 0;
  }
  const head = blockText(block).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  if (head) compact.head = clip(head, 80);
  compact.detail = "생략";
  return compact;
};

export const refineFormSnapshot = (blocks, request, budget = 18000) => {
  const list = Array.isArray(blocks) ? blocks : [];
  const whole = compactFormSnapshot(list);
  if (list.length <= FORM_DRAFT_MAX_BLOCKS && JSON.stringify(whole).length <= budget) {
    return JSON.stringify(whole);
  }
  const terms = requestTerms(request);
  const said = squashText(request);
  const score = (block) => {
    const text = squashText(blockText(block));
    const hits = terms.reduce((sum, term) => (text.includes(squashText(term)) ? sum + 1 : sum), 0);
    // "별 무 리 학 교 장"처럼 띄어 쓴 짧은 글을 그대로 옮겨 적은 요청도 그 블록을 가리킨다.
    const quoted = text.length >= 3 && text.length <= 60 && said.includes(text) ? 2 : 0;
    return hits + quoted;
  };
  const ranked = list
    .map((block, index) => ({ index, hits: score(block) }))
    .filter((row) => row.hits > 0)
    .sort((a, b) => b.hits - a.hits || a.index - b.index);
  const entries = list.map((block, index) => outlineBlock(block, index));
  let size = JSON.stringify(entries).length;
  for (const { index } of ranked) {
    const full = { ...compactFormSnapshot([list[index]])[0], index };
    const grow = JSON.stringify(full).length - JSON.stringify(entries[index]).length;
    if (size + grow > budget) continue;
    entries[index] = full;
    size += grow;
  }
  return JSON.stringify(entries);
};

export const compactFormSnapshot = (blocks) => {
  if (!Array.isArray(blocks)) return [];
  return blocks.slice(0, FORM_DRAFT_MAX_BLOCKS).map((block) => {
    const type = String(block?.type || "paragraph");
    const data = block?.data || {};
    const compact = { id: String(block?.id || ""), type };
    if (type === "paragraph") {
      compact.text = clip(data.text || "", FORM_DRAFT_TEXT_CHARS);
      return compact;
    }
    if (type === "divider") return compact;
    if (type === "chart") {
      compact.data = data;
      return compact;
    }
    if (type === "image") {
      compact.type = "image";
      compact.kept = true;
      return compact;
    }
    if (type === "table") {
      const table = Array.isArray(data.table) ? data.table : [];
      compact.rows = table.length;
      compact.cols = table[0]?.length || 0;
      compact.table = table.map((row) =>
        (Array.isArray(row) ? row : []).map((cell) => compactCell(cell))
      );
      if (data.dataRepeat) compact.dataRepeat = data.dataRepeat;
      if (Array.isArray(data.dataFilter) && data.dataFilter.length) {
        compact.dataFilter = data.dataFilter;
      }
      if (Array.isArray(data.dataOrFilter) && data.dataOrFilter.length) {
        compact.dataOrFilter = data.dataOrFilter;
      }
      if (Array.isArray(data.dataCellFilter) && data.dataCellFilter.length) {
        compact.dataCellFilter = data.dataCellFilter;
      }
      if (Array.isArray(data.dataOrder) && data.dataOrder.length) {
        compact.dataOrder = data.dataOrder;
      }
    }
    return compact;
  });
};

const collectInputIds = (blocks) => {
  const ids = new Set();
  for (const block of Array.isArray(blocks) ? blocks : []) {
    const table = block?.data?.table;
    if (!Array.isArray(table)) continue;
    for (const row of table) {
      if (!Array.isArray(row)) continue;
      for (const cell of row) {
        if (cell?.type === "input" && cell.id) ids.add(String(cell.id));
      }
    }
  }
  return ids;
};

const normalizeSelectOptions = (raw) => {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 30)
    .map((opt, i) => {
      if (opt && typeof opt === "object") {
        const text = clip(opt.text || opt.value || opt.label || "", 40);
        const value = clip(opt.value || opt.text || opt.id || text, 40);
        if (!text && !value) return null;
        return {
          id: String(opt.id || `opt_${i}`),
          text: text || value,
          value: value || text,
        };
      }
      const s = clip(opt, 40);
      if (!s) return null;
      return { id: `opt_${i}`, text: s, value: s };
    })
    .filter(Boolean);
};

const normalizeDataText = (raw, allowedLocations) => {
  if (!Array.isArray(raw)) return undefined;
  const allow =
    allowedLocations instanceof Set
      ? allowedLocations
      : new Set(Array.isArray(allowedLocations) ? allowedLocations : []);
  const out = [];
  for (const item of raw.slice(0, 40)) {
    if (typeof item === "string") {
      const t = clip(item, FORM_DRAFT_TEXT_CHARS);
      if (t) out.push(t);
      continue;
    }
    if (!item || typeof item !== "object") continue;
    if (item.tag === "BR") {
      out.push({ tag: "BR" });
      continue;
    }
    if (item.tag === "DATA") {
      const location = String(item.location || "").trim();
      if (!location) continue;
      if (allow.size > 0 && !allow.has(location)) continue;
      out.push({ tag: "DATA", location });
    }
  }
  return out.length ? out : undefined;
};

const normalizeFilterList = (raw) => {
  if (!Array.isArray(raw)) return undefined;
  const out = [];
  for (const item of raw.slice(0, 20)) {
    if (!item || typeof item !== "object") continue;
    const operator = FORM_DRAFT_FILTER_OPS.has(item.operator)
      ? item.operator
      : "===";
    const row = {
      key: String(item.key || newId("flt")),
      by: clip(item.by || "", 120),
      operator,
      value: clip(item.value || "", 80),
    };
    if (item.cell) row.cell = clip(item.cell, 80);
    if (!row.by) continue;
    out.push(row);
  }
  return out.length ? out : undefined;
};

const normalizeOrderList = (raw) => {
  if (!Array.isArray(raw)) return undefined;
  const out = [];
  for (const item of raw.slice(0, 10)) {
    if (!item || typeof item !== "object") continue;
    const by = clip(item.by || "", 120);
    if (!by) continue;
    out.push({
      key: String(item.key || newId("ord")),
      by,
      priority: clip(item.priority || "", 20),
      order: item.order === "desc" ? "desc" : "asc",
    });
  }
  return out.length ? out : undefined;
};

const normalizeDataRepeat = (raw, allowedRepeatBy) => {
  if (!raw || typeof raw !== "object") return undefined;
  const by = String(raw.by || "").trim();
  if (!by) return undefined;
  const allow =
    allowedRepeatBy instanceof Set
      ? allowedRepeatBy
      : new Set(Array.isArray(allowedRepeatBy) ? allowedRepeatBy : []);
  if (allow.size > 0 && !allow.has(by)) return undefined;
  const index = Number(raw.index);
  const max = Number(raw.max);
  return {
    by,
    index: Number.isFinite(index) && index >= 0 ? Math.floor(index) : 0,
    max:
      Number.isFinite(max) && max > 0
        ? Math.min(100, Math.floor(max))
        : "",
  };
};

const normalizeCell = (raw, ctx) => {
  const type = FORM_DRAFT_CELL_TYPES.has(raw?.type) ? raw.type : "paragraph";
  const id = String(raw?.id || "").trim() || newId("c");
  const cell = {
    id,
    type,
    data: { text: clip(raw?.data?.text ?? raw?.text ?? "", FORM_DRAFT_TEXT_CHARS) },
  };
  if (raw?.name) cell.name = clip(raw.name, 80);
  assignCellStyle(cell, raw);
  if (raw?.required) cell.required = true;
  if (raw?.placeholder) cell.placeholder = clip(raw.placeholder, 80);
  if (type === "timeRange" || type === "checkbox") {
    if (raw?.timeRangeStart) cell.timeRangeStart = clip(raw.timeRangeStart, 8);
    if (raw?.timeRangeEnd) cell.timeRangeEnd = clip(raw.timeRangeEnd, 8);
  }
  if (type === "timeRange" && raw?.timeRangeDisplayText) {
    cell.timeRangeDisplayText = clip(raw.timeRangeDisplayText, 40);
  }
  if (type === "select") {
    cell.options = normalizeSelectOptions(raw?.options);
  }
  if (type === "data") {
    const dataText = normalizeDataText(raw?.dataText, ctx.allowedLocations);
    if (dataText) cell.dataText = dataText;
  }
  if (ctx.formType === "syllabus" && ctx.existingInputIds?.has(id) === false) {
    // new input ids are allowed on create; refine is handled in ops
  }
  return cell;
};

const normalizeTableData = (raw, ctx) => {
  const tableRaw = Array.isArray(raw?.table) ? raw.table : [];
  const rowCount = Math.min(
    FORM_DRAFT_MAX_ROWS,
    Math.max(1, tableRaw.length || 1)
  );
  const colCount = Math.min(
    FORM_DRAFT_MAX_COLS,
    Math.max(
      1,
      tableRaw.reduce(
        (max, row) => Math.max(max, Array.isArray(row) ? row.length : 0),
        Array.isArray(raw?.columns) ? raw.columns.length : 0
      ) || 1
    )
  );
  const table = [];
  for (let r = 0; r < rowCount; r += 1) {
    const srcRow = Array.isArray(tableRaw[r]) ? tableRaw[r] : [];
    const row = [];
    for (let c = 0; c < colCount; c += 1) {
      row.push(normalizeCell(expandCell(srcRow[c]), ctx));
    }
    table.push(row);
  }
  const columns = Array.isArray(raw?.columns)
    ? raw.columns
        .slice(0, colCount)
        .map((n) => {
          const v = Number(n);
          return Number.isFinite(v) && v > 0 ? v : 1;
        })
    : [];
  while (columns.length < colCount) columns.push(1);
  const data = { columns, table };
  const dataRepeat = normalizeDataRepeat(raw?.dataRepeat, ctx.allowedRepeatBy);
  if (dataRepeat) data.dataRepeat = dataRepeat;
  const dataFilter = normalizeFilterList(raw?.dataFilter);
  if (dataFilter) data.dataFilter = dataFilter;
  const dataOrFilter = normalizeFilterList(raw?.dataOrFilter);
  if (dataOrFilter) data.dataOrFilter = dataOrFilter;
  const dataCellFilter = normalizeFilterList(raw?.dataCellFilter);
  if (dataCellFilter) data.dataCellFilter = dataCellFilter;
  const dataOrder = normalizeOrderList(raw?.dataOrder);
  if (dataOrder) data.dataOrder = dataOrder;
  return data;
};

/**
 * 그래프 출처(source)에서 고를 수 있는 필드 이름.
 * location "학교//evaluation//1쿼터/점수" → source "학교//evaluation" 의 필드 "1쿼터/점수".
 * [합산]·[누계합산] 같은 표 전용 계산 필드는 뺀다 (그래프는 aggregate 로 직접 합친다).
 */
export const chartFieldsForSource = (source, allowedLocations) => {
  const prefix = `${source}//`;
  const fields = new Set();
  for (const loc of allowedLocations || []) {
    if (!loc.startsWith(prefix)) continue;
    const field = loc.slice(prefix.length);
    if (!field || field.includes("[") || field.includes("//")) continue;
    fields.add(field);
  }
  return fields;
};

const finiteOrUndefined = (value) => {
  if (value === "" || value == null) return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
};

const pickEnum = (value, allowed, fallback) =>
  allowed.has(value) ? value : fallback;

/**
 * 그래프 블록 data 정규화. 출처·필드는 카탈로그에 있는 것만 남기고,
 * 값으로 쓸 필드가 하나도 없으면 null (빈 그래프는 만들지 않는다).
 */
export const normalizeChartData = (raw, ctx) => {
  if (!raw || typeof raw !== "object") return null;
  const source = String(raw.source || "").trim();
  const allowRepeat = ctx.allowedRepeatBy || new Set();
  if (!source || (allowRepeat.size > 0 && !allowRepeat.has(source))) {
    return null;
  }
  const fields = chartFieldsForSource(source, ctx.allowedLocations);
  const known = (field) => fields.size === 0 || fields.has(field);

  const categoryField = String(raw.categoryField || "").trim();
  if (!categoryField || !known(categoryField)) return null;

  const chartType = pickEnum(raw.chartType, FORM_DRAFT_CHART_TYPES, "bar");
  const maxSeries =
    chartType === "pie" || chartType === "donut"
      ? 1
      : FORM_DRAFT_CHART_MAX_SERIES;
  const series = [];
  for (const item of Array.isArray(raw.series) ? raw.series : []) {
    const field = String(
      (item && typeof item === "object" ? item.field : item) || ""
    ).trim();
    if (!field || !known(field) || field === categoryField) continue;
    if (series.some((s) => s.field === field)) continue;
    const entry = { field };
    const label = clip(item?.label || "", 30);
    if (label && label !== field) entry.label = label;
    series.push(entry);
    if (series.length >= maxSeries) break;
  }
  if (!series.length) return null;

  const filters = (normalizeFilterList(raw.filters) || []).filter((f) =>
    known(f.by)
  );
  const width = Number(raw.width);
  const data = {
    width: CHART_WIDTHS.includes(width) ? width : 100,
    title: clip(raw.title || "", 60),
    chartType,
    source,
    categoryField,
    series,
    aggregate: pickEnum(raw.aggregate, CHART_AGGREGATES, "avg"),
    filters,
    sort: pickEnum(raw.sort, CHART_SORTS, "original"),
    palette: pickEnum(raw.palette, CHART_PALETTES, "default"),
    height: pickEnum(raw.height, CHART_HEIGHTS, "medium"),
    valueLabels: pickEnum(raw.valueLabels, CHART_VALUE_LABELS, "auto"),
    showLegend: raw.showLegend !== false,
    showGrid: raw.showGrid !== false,
    smooth: raw.smooth === true,
    showTable: raw.showTable === true,
  };
  const unit = clip(raw.unit || "", 10);
  if (unit) data.unit = unit;
  const min = finiteOrUndefined(raw.min);
  const max = finiteOrUndefined(raw.max);
  if (min !== undefined) data.min = min;
  if (max !== undefined && (min === undefined || max > min)) data.max = max;
  return data;
};

const normalizeBlock = (raw, ctx) => {
  const type = FORM_DRAFT_BLOCK_TYPES.has(raw?.type) ? raw.type : null;
  if (!type) return null;
  const id = String(raw?.id || "").trim() || newId("b");
  if (type === "paragraph") {
    return {
      id,
      type,
      data: { text: clip(raw?.data?.text ?? raw?.text ?? "", FORM_DRAFT_TEXT_CHARS) },
    };
  }
  if (type === "divider") {
    return { id, type, data: {} };
  }
  if (type === "chart") {
    // 그래프는 학생 데이터가 있는 출력 양식에서만 그려진다.
    if (ctx.formType !== "print") return null;
    const data = normalizeChartData(raw?.data || raw, ctx);
    return data ? { id, type, data } : null;
  }
  return { id, type: "table", data: normalizeTableData(raw?.data || raw, ctx) };
};

const findBlock = (blocks, blockId) =>
  (Array.isArray(blocks) ? blocks : []).find(
    (b) => String(b?.id) === String(blockId)
  );

const normalizeCellPatch = (raw, ctx, existingCell) => {
  if (!raw || typeof raw !== "object") return null;
  const patch = {};
  if (FORM_DRAFT_CELL_TYPES.has(raw.type)) patch.type = raw.type;
  if (raw.name != null) patch.name = clip(raw.name, 80);
  if (raw.required != null) patch.required = !!raw.required;
  if (raw.placeholder != null) patch.placeholder = clip(raw.placeholder, 80);
  assignCellStyle(patch, raw, { allowUnsetHeader: true });
  if (raw.timeRangeStart != null) {
    patch.timeRangeStart = clip(raw.timeRangeStart, 8);
  }
  if (raw.timeRangeEnd != null) patch.timeRangeEnd = clip(raw.timeRangeEnd, 8);
  if (raw.timeRangeDisplayText != null) {
    patch.timeRangeDisplayText = clip(raw.timeRangeDisplayText, 40);
  }
  if (raw.options != null) patch.options = normalizeSelectOptions(raw.options);
  if (raw.dataText != null) {
    const dataText = normalizeDataText(raw.dataText, ctx.allowedLocations);
    if (dataText) patch.dataText = dataText;
  }
  if (raw.data != null || raw.text != null) {
    const text = clip(raw.data?.text ?? raw.text ?? "", FORM_DRAFT_TEXT_CHARS);
    patch.data = { ...(existingCell?.data || {}), text };
  }
  if (ctx.formType === "syllabus" && existingCell?.type === "input") {
    delete patch.id;
  }
  return Object.keys(patch).length ? patch : null;
};

const normalizeBlockDataPatch = (raw, ctx) => {
  if (!raw || typeof raw !== "object") return null;
  const patch = {};
  if (raw.text != null) patch.text = clip(raw.text, FORM_DRAFT_TEXT_CHARS);
  const dataRepeat = normalizeDataRepeat(raw.dataRepeat, ctx.allowedRepeatBy);
  if (dataRepeat) patch.dataRepeat = dataRepeat;
  const dataFilter = normalizeFilterList(raw.dataFilter);
  if (dataFilter) patch.dataFilter = dataFilter;
  const dataOrFilter = normalizeFilterList(raw.dataOrFilter);
  if (dataOrFilter) patch.dataOrFilter = dataOrFilter;
  const dataCellFilter = normalizeFilterList(raw.dataCellFilter);
  if (dataCellFilter) patch.dataCellFilter = dataCellFilter;
  const dataOrder = normalizeOrderList(raw.dataOrder);
  if (dataOrder) patch.dataOrder = dataOrder;
  if (Array.isArray(raw.columns)) {
    patch.columns = raw.columns.slice(0, FORM_DRAFT_MAX_COLS).map((n) => {
      const v = Number(n);
      return Number.isFinite(v) && v > 0 ? v : 1;
    });
  }
  return Object.keys(patch).length ? patch : null;
};

// 새 행·열의 칸 하나. 글이면 문자열, 칸 설정이면 객체({ type, name, text, ... }).
const addedCellPatch = (raw, ctx) => {
  if (raw == null || raw === "") return null;
  if (typeof raw === "string" || typeof raw === "number") {
    return normalizeCellPatch({ text: String(raw) }, ctx, null);
  }
  return normalizeCellPatch(raw, ctx, null);
};

const blankCell = () => ({ type: "paragraph", data: { text: "" } });

/**
 * 다듬기 ops를 앞에서부터 차례로 가상으로 적용하며 검사한다. 표의 행·열 수를 따라가므로
 * addRow 뒤에 새 행을 가리키는 updateCell이 버려지지 않는다(#741: 추가한 행의 라벨이 비어 있음).
 * addRow·addColumn의 cells는 새 칸에 넣을 내용이며 updateCell로 펼친다(편집기 적용 코드는 그대로).
 */
export const normalizeFormDraftOps = (rawOps, ctx) => {
  const currentBlocks = Array.isArray(ctx.currentBlocks) ? ctx.currentBlocks : [];
  const tables = new Map();
  const live = new Set(currentBlocks.map((b) => String(b?.id)));
  const tableOf = (blockId) => {
    if (tables.has(blockId)) return tables.get(blockId);
    const block = findBlock(currentBlocks, blockId);
    if (block?.type !== "table" || !Array.isArray(block.data?.table)) return null;
    const rows = block.data.table.map((row) => (Array.isArray(row) ? [...row] : []));
    tables.set(blockId, rows);
    return rows;
  };
  const ops = [];
  const fillCell = (blockId, rows, row, col, rawCell) => {
    const patch = addedCellPatch(rawCell, ctx);
    if (!patch || !rows[row]?.[col]) return;
    rows[row][col] = { ...rows[row][col], ...patch };
    ops.push({ op: "updateCell", blockId, row, col, patch });
  };
  for (const raw of (Array.isArray(rawOps) ? rawOps : []).slice(
    0,
    FORM_DRAFT_MAX_OPS
  )) {
    const op = String(raw?.op || "").trim();
    if (!FORM_DRAFT_OPS.has(op)) continue;
    if (op === "addBlock") {
      const block = normalizeBlock(raw.block || raw, ctx);
      if (!block) continue;
      const afterId = raw.afterId ? String(raw.afterId) : ""; // "top"은 맨 위(formDraftApply.js)
      ops.push({ op, ...(afterId ? { afterId } : {}), block });
      live.add(String(block.id));
      if (block.type === "table") tables.set(String(block.id), block.data.table.map((row) => [...row]));
      continue;
    }
    const blockId = String(raw?.blockId || "").trim();
    if (!blockId || !live.has(blockId)) continue;
    const block = findBlock(currentBlocks, blockId) || (tables.has(blockId) ? { type: "table" } : null);
    if (!block) continue;

    if (op === "removeBlock") {
      if (block.type === "image") continue;
      ops.push({ op, blockId });
      live.delete(blockId);
      tables.delete(blockId);
      continue;
    }
    if (op === "updateBlockData" && block.type === "chart") {
      // 바꾼 값과 기존 설정을 합쳐 다시 검사하고, 통째로 바꾼다.
      const rawPatch = raw.patch || raw.data || {};
      const data = normalizeChartData(
        { ...(block.data || {}), ...(rawPatch || {}) },
        ctx
      );
      if (!data) continue;
      ops.push({ op, blockId, patch: data });
      continue;
    }
    if (op === "updateBlockData") {
      const patch = normalizeBlockDataPatch(raw.patch || raw.data || raw, ctx);
      if (!patch) continue;
      ops.push({ op, blockId, patch });
      continue;
    }
    const rows = tableOf(blockId);
    if (!rows) continue;
    if (op === "addRow" || op === "addColumn") {
      const rowCount = rows.length;
      const colCount = rows[0]?.length || 1;
      if (op === "addRow" && rowCount >= FORM_DRAFT_MAX_ROWS) continue;
      if (op === "addColumn" && colCount >= FORM_DRAFT_MAX_COLS) continue;
      const last = op === "addRow" ? rowCount - 1 : colCount - 1;
      const given = raw.afterRow ?? raw.afterCol ?? raw.after;
      const rawAfter = given == null || given === "" ? NaN : Number(given);
      // 자리를 말하지 않으면 맨 끝에 넣는다(예전엔 맨 위로 들어갔다). 편집기에는 정한 자리를 그대로 넘긴다.
      const after = Number.isInteger(rawAfter) ? Math.max(-1, Math.min(rawAfter, last)) : last;
      const at = Math.max(0, after + 1);
      ops.push({ op, blockId, after });
      const cells = Array.isArray(raw.cells) ? raw.cells : [];
      if (op === "addRow") {
        rows.splice(at, 0, Array.from({ length: colCount }, blankCell));
        cells.slice(0, colCount).forEach((cell, col) => fillCell(blockId, rows, at, col, cell));
      } else {
        for (const row of rows) row.splice(at, 0, blankCell());
        cells.slice(0, rows.length).forEach((cell, row) => fillCell(blockId, rows, row, at, cell));
      }
      continue;
    }
    if (op === "updateCell" || op === "setDataText") {
      const row = Number(raw.row);
      const col = Number(raw.col);
      if (!Number.isInteger(row) || !Number.isInteger(col)) continue;
      const cell = rows[row]?.[col];
      if (!cell) continue;
      if (op === "setDataText") {
        const dataText = normalizeDataText(
          raw.dataText || raw.patch?.dataText,
          ctx.allowedLocations
        );
        if (!dataText) continue;
        rows[row][col] = { ...cell, type: "data", dataText };
        ops.push({ op, blockId, row, col, dataText });
        continue;
      }
      const patch = normalizeCellPatch(raw.patch || raw, ctx, cell);
      if (!patch) continue;
      rows[row][col] = { ...cell, ...patch };
      ops.push({ op, blockId, row, col, patch });
    }
  }
  return ops;
};

/** 다듬기 결과를 사람 말로. 새로 넣은 행·열이 비어 있으면 그 사실도(#741). */
export const describeFormRefine = (ops, currentBlocks = []) => {
  const list = Array.isArray(ops) ? ops : [];
  const count = (name) => list.filter((o) => o.op === name).length;
  const added = [];
  let cellEdits = 0;
  const tables = new Map();
  const tableOf = (blockId) => {
    if (tables.has(blockId)) return tables.get(blockId);
    const block = findBlock(currentBlocks, blockId);
    const rows = Array.isArray(block?.data?.table) ? block.data.table.map((row) => row.map(() => null)) : null;
    tables.set(blockId, rows);
    return rows;
  };
  for (const op of list) {
    if (op.op === "addBlock" && op.block?.type === "table") {
      tables.set(String(op.block.id), op.block.data.table.map((row) => row.map(() => null)));
    }
    const rows = op.blockId ? tableOf(op.blockId) : null;
    if (!rows) continue;
    if (op.op === "addRow") {
      const at = Math.max(0, op.after + 1);
      const mark = { kind: "row", filled: false };
      rows.splice(at, 0, Array.from({ length: rows[0]?.length || 1 }, () => mark));
      added.push(mark);
    } else if (op.op === "addColumn") {
      const at = Math.max(0, op.after + 1);
      const mark = { kind: "col", filled: false };
      for (const row of rows) row.splice(at, 0, mark);
      added.push(mark);
    } else if ((op.op === "updateCell" || op.op === "setDataText") && op.row >= 0 && op.row < rows.length) {
      const mark = rows[op.row]?.[op.col];
      if (!mark) {
        cellEdits += 1;
        continue;
      }
      const text = op.op === "setDataText" ? "data" : String(op.patch?.data?.text || op.patch?.name || "").trim();
      const typed = op.op === "updateCell" && op.patch?.type && op.patch.type !== "paragraph";
      if (text || typed) mark.filled = true;
    }
  }
  const parts = [];
  const rowsAdded = count("addRow");
  const colsAdded = count("addColumn");
  if (cellEdits > 0) parts.push(`칸 ${cellEdits}곳 고침`);
  if (rowsAdded) parts.push(`행 ${rowsAdded}개 추가`);
  if (colsAdded) parts.push(`열 ${colsAdded}개 추가`);
  if (count("addBlock")) parts.push(`블록 ${count("addBlock")}개 추가`);
  if (count("removeBlock")) parts.push(`블록 ${count("removeBlock")}개 삭제`);
  if (count("updateBlockData")) parts.push(`블록 설정 ${count("updateBlockData")}곳 바꿈`);
  const emptyRows = added.filter((m) => m.kind === "row" && !m.filled).length;
  const emptyCols = added.filter((m) => m.kind === "col" && !m.filled).length;
  const empty = [emptyRows ? `행 ${emptyRows}개` : "", emptyCols ? `열 ${emptyCols}개` : ""].filter(Boolean).join("·");
  return { text: parts.join(", "), emptyAdds: emptyRows + emptyCols, emptyNote: empty ? `새로 넣은 ${empty}는 칸이 비어 있습니다. 필요하면 내용을 알려 주세요.` : "" };
};

export const normalizeFormDraft = (parsed, options = {}) => {
  const formType = resolveFormDraftType(options.formType || parsed?.formType);
  const requestedMode =
    options.writeMode === "refine" || parsed?.writeMode === "refine"
      ? "refine"
      : "create";
  const ctx = {
    formType,
    allowedLocations: options.allowedLocations || new Set(),
    allowedRepeatBy: options.allowedRepeatBy || new Set(),
    existingInputIds: collectInputIds(options.currentBlocks),
    currentBlocks: options.currentBlocks || [],
  };

  const hasOps = Array.isArray(parsed?.ops) && parsed.ops.length > 0;
  // 교사가 「해당 부분만 수정」을 고른 다듬기는 ops가 비어도 새 양식으로 바꾸지 않는다. 새 양식으로 바꾸면
  // 블록 없는 새 양식이 되어 "생성 가능한 양식 블록이 없습니다"로 끝났다(#725). 빈 ops로 돌려 다시 묻게 한다.
  if (requestedMode === "refine" && (hasOps || options.writeMode === "refine")) {
    const ops = normalizeFormDraftOps(parsed.ops, ctx);
    return {
      writeMode: "refine",
      formType,
      title: clip(parsed?.title || options.currentTitle || "", FORM_DRAFT_TITLE_CHARS),
      ops,
    };
  }

  const rawBlocks = Array.isArray(parsed?.blocks)
    ? parsed.blocks
    : Array.isArray(parsed?.data)
      ? parsed.data
      : [];
  const blocks = rawBlocks
    .slice(0, FORM_DRAFT_MAX_BLOCKS)
    .map((b) => normalizeBlock(b, ctx))
    .filter(Boolean);
  return {
    writeMode: "create",
    formType,
    title: clip(
      parsed?.title || options.currentTitle || FORM_DRAFT_TYPE_LABELS[formType],
      FORM_DRAFT_TITLE_CHARS
    ),
    blocks,
  };
};

const evaluationLocationsForSchool = (schoolId, seasons) => {
  const locations = [
    `${schoolId}//evaluation//학년도`,
    `${schoolId}//evaluation//학년`,
  ];
  const subjectLabels = new Set();
  const yearFields = new Set();
  const termFields = new Map();
  for (const season of Array.isArray(seasons) ? seasons : []) {
    for (const lb of season?.subjects?.label || []) {
      if (lb) subjectLabels.add(String(lb));
    }
    const term = String(season?.term || "").trim();
    if (term && !termFields.has(term)) termFields.set(term, new Set());
    for (const ev of season?.formEvaluation || []) {
      const label = String(ev?.label || "").trim();
      if (!label) continue;
      if (ev.combineBy === "year") yearFields.add(label);
      else if (term) termFields.get(term).add(label);
    }
  }
  for (const lb of subjectLabels) {
    locations.push(`${schoolId}//evaluation//${lb}`);
  }
  for (const label of yearFields) {
    locations.push(`${schoolId}//evaluation//연도별/${label}`);
  }
  const terms = [...termFields.keys()].sort();
  for (const term of terms) {
    locations.push(`${schoolId}//evaluation//${term}/단위수`);
    for (const label of termFields.get(term) || []) {
      locations.push(`${schoolId}//evaluation//${term}/${label}`);
    }
  }
  return { locations, terms };
};

export const buildFormDraftDataCatalog = (school, seasons = []) => {
  const schoolId = String(school?.schoolId || "").trim();
  const schoolName = String(school?.schoolName || schoolId || "학교").trim();
  const locations = [];
  const repeatBy = [];
  if (schoolId) {
    for (const archive of school?.formArchive || []) {
      const label = String(archive?.label || "").trim();
      if (!label) continue;
      const by = `${schoolId}//archive//${label}`;
      repeatBy.push({ by, label: `${schoolName}-${label}` });
      for (const field of archive?.fields || []) {
        const fieldLabel = String(field?.label || "").trim();
        if (!fieldLabel) continue;
        locations.push(`${schoolId}//archive//${label}//${fieldLabel}`);
        if (field.runningTotal) {
          locations.push(
            `${schoolId}//archive//${label}//${fieldLabel}[누계합산]`
          );
        }
        if (field.total) {
          locations.push(`${schoolId}//archive//${label}//${fieldLabel}[합산]`);
        }
      }
    }
    repeatBy.push({
      by: `${schoolId}//evaluation`,
      label: `${schoolName}-평가`,
    });
    const ev = evaluationLocationsForSchool(schoolId, seasons);
    locations.push(...ev.locations);
  }

  const locationSet = new Set(locations);
  const repeatSet = new Set(repeatBy.map((r) => r.by));
  const lines = [];
  if (repeatBy.length) {
    lines.push("반복(dataRepeat.by):");
    for (const r of repeatBy) lines.push(`- ${r.by} (${r.label})`);
  }
  if (repeatBy.length) {
    lines.push(
      "그래프(chart) source 는 위 반복 값과 같고, 필드는 그 source 아래 location 의 끝 이름입니다 (예: 학교//evaluation//1쿼터/점수 → source 학교//evaluation, 필드 1쿼터/점수)."
    );
  }
  if (locations.length) {
    lines.push("데이터 location (data 셀 dataText):");
    for (const loc of locations.slice(0, 120)) lines.push(`- ${loc}`);
    if (locations.length > 120) {
      lines.push(`…외 ${locations.length - 120}개`);
    }
  }
  return {
    schoolId,
    schoolName,
    locations,
    repeatBy,
    allowedLocations: locationSet,
    allowedRepeatBy: repeatSet,
    catalogText: lines.join("\n") || "(연결 가능한 내부 데이터 없음)",
  };
};

export const formDraftTypeRules = (formType) => {
  // 글 칸은 화면에서 고정 글이다. 모델이 빈 글 칸을 '적는 자리'로 두거나 한 표에 두 목록을 섞었다(2026-12-11 9차 측정).
  const fillHint = `- 쓰는 사람이 적는 칸은 input, 체크하는 칸은 checkbox입니다. paragraph 칸은 화면에서 고정 글이라 적을 수 없습니다.
- 한 표에는 한 목록만 두세요. 머리가 「기록·완료·확인」처럼 채우는 열이면 그 열 칸은 모두 input·checkbox입니다.`;
  const styleHint = `셀 스타일(화이트리스트): backgroundColor(#hex/rgb), fontSize(10-36px), fontWeight(400|500|600|700), align, isHeader, borderWidth/Color/Style.
헤더·라벨 칸은 배경·굵기로 구분해 문서처럼 보이게 하세요.`;
  if (formType === "syllabus") {
    return `강의계획서 규칙:
- 교사가 채울 칸은 type=input. id가 수업 데이터 키이므로 기존 input id를 바꾸지 마세요.
- name은 화면 라벨, required는 필수 여부.
- 제목·안내 문구는 paragraph 셀. 선택형은 select.
- 개설배경·학습내용·주차별·평가계획은 한 칸 한 줄이 아니라 문장 단위로 충분히 쓰세요.
- 과목·강의실·시간·학점·수강정원·개설자·교사는 Altsis가 수업마다 계획서 위에 저절로 보여 줍니다. 양식에는 이 값을 불러오는 칸이 없으니 다시 넣지 마세요.
${fillHint}
- ${styleHint}`;
  }
  if (formType === "print") {
    return `출력 양식 규칙:
- 학생·학기 값은 data 셀의 dataText에 { "tag": "DATA", "location": "카탈로그 경로" } 만 쓰세요.
- 카탈로그에 없는 location은 쓰지 마세요.
- 학생/평가 반복 표는 dataRepeat.by를 카탈로그 반복 값으로 지정하세요.
- 라벨은 paragraph, 값은 data. 헤더 행은 음영.
- 이미지 블록은 만들지 마세요.
- 성적·출결 같은 숫자를 한눈에 보여 줄 때는 그래프(chart) 블록을 쓸 수 있습니다. 표를 대신하지 말고, 요청이 있거나 숫자 추이·비교가 문서 목적에 맞을 때만 넣으세요.
- ${styleHint}`;
  }
  return `시간표 규칙:
- 행은 시각·교시, 열은 요일(월~금 또는 월~일). 요일×교시 격자를 채우세요.
- 시각 칸: type=time 또는 timeRange(timeRangeStart/End, timeRangeDisplayText=교시명).
- 선택 가능한 수업 칸: type=checkbox, name은 저장 키(예: 월1, 화2). 저장 키는 양식을 쓰는 사람에게 필요 없으니 안내 문구에 쓰지 마세요.
- 고정 안내 문구는 paragraph로 짧게. 안내문은 표에 실제로 있는 것만 말하세요(시각을 넣지 않은 표에서 교시별 시각을 말하지 않음).
- 요일·교시 헤더는 배경·굵기.
${fillHint}
- ${styleHint}`;
};

/** 사용자가 채우는 칸. */
const FILL_CELL_TYPES = new Set(["input", "select", "checkbox", "time", "timeRange"]);
const cellText = (cell) => String(cell?.data?.text || "").trim();
const isLabelCell = (cell) => cell && !FILL_CELL_TYPES.has(cell.type) && Boolean(cellText(cell));

/**
 * 만든 양식에서 쓰는 사람이 무엇을 적을지 알 수 없는 칸을 찾는다.
 *
 * 2026-12-11 실측: 주간 학습 계획서 초안의 "작성 정보" 줄에 이름 없는 빈 칸 5개가 나왔다.
 * 칸의 이름은 바로 왼쪽 글 칸, 같은 열 위쪽의 머리 칸, 또는 칸 안 안내(placeholder)로 보인다.
 * 셋 다 없는 칸을 돌려준다(새로 만든 양식만, 다듬기 ops는 보지 않는다).
 * @returns {{ blockId: string, row: number, col: number, rowLabel: string }[]}
 */
export const unlabeledFormCells = (draft) => {
  if (!draft || draft.writeMode !== "create" || !Array.isArray(draft.blocks)) return [];
  const found = [];
  for (const block of draft.blocks) {
    const table = block?.type === "table" ? block.data?.table : null;
    if (!Array.isArray(table)) continue;
    table.forEach((row, r) => {
      (row || []).forEach((cell, c) => {
        if (!FILL_CELL_TYPES.has(cell?.type) || String(cell.placeholder || "").trim()) return;
        if (c > 0 && isLabelCell(row[c - 1])) return;
        let above = r - 1;
        while (above >= 0 && FILL_CELL_TYPES.has(table[above]?.[c]?.type)) above -= 1;
        if (above >= 0 && isLabelCell(table[above]?.[c])) return;
        found.push({
          blockId: block.id,
          row: r + 1,
          col: c + 1,
          rowLabel: (row.find(isLabelCell) && cellText(row.find(isLabelCell))) || "",
        });
      });
    });
  }
  return found;
};

// 칸 아래에 쓰는 사람이 적거나 체크해야 하는 머리말. "점검 항목"처럼 목록 이름인 머리말은 들지 않는다.
const FILL_HEADER = /(기록|메모|작성란|소감|반성|완료|표시|체크|확인|서명|점수|여부|실천)$/;
const headerName = (cell) => cellText(cell).replace(/\([^)]*\)/g, "").trim();

/**
 * 머리 행이 '적을 칸'이라고 한 열에 적을 수 없는 칸이 있는 곳을 찾는다.
 *
 * 2026-12-11 9차 측정: 주간 학습 계획서의 점검 표(점검 항목 · 기록 · 완료 · 표시)에서 "완료" 열 칸에
 * 둘째 점검 목록("계획한 학습 시간 점검" 등)이 글로 들어가, 두 목록이 한 표에 엉켰다. 또 글 칸
 * (paragraph)은 화면에서 고정 글이라, 머리가 "기록"인 열에 빈 글 칸을 두면 아무도 적을 수 없다.
 * 이름 없는 칸(unlabeledFormCells)의 반대쪽이다: 이름은 있는데 그 아래에 채울 칸이 없다.
 * 종이로 뽑는 출력 양식은 빈 글 칸이 손으로 적는 자리라서 보지 않는다.
 * @returns {{ blockId: string, row: number, col: number, header: string, kind: "tangled"|"blank" }[]}
 */
export const headerColumnMismatches = (draft) => {
  if (!draft || draft.writeMode !== "create" || draft.formType === "print" || !Array.isArray(draft.blocks)) return [];
  const found = [];
  for (const block of draft.blocks) {
    const table = block?.type === "table" ? block.data?.table : null;
    if (!Array.isArray(table) || table.length < 2) continue;
    const head = table[0] || [];
    const labels = head.filter(isLabelCell).length;
    if (labels < 2 || head.some((cell) => FILL_CELL_TYPES.has(cell?.type))) continue;
    head.forEach((headCell, c) => {
      if (c === 0 || !FILL_HEADER.test(headerName(headCell))) return;
      for (let r = 1; r < table.length; r += 1) {
        const row = table[r] || [];
        const cell = row[c];
        if (!cell || FILL_CELL_TYPES.has(cell.type) || cell.type === "data") continue;
        const rowHasFill = row.some((x) => FILL_CELL_TYPES.has(x?.type));
        const otherLabels = row.filter((x, i) => i !== 0 && isLabelCell(x)).length;
        // 첫 칸만 글인 줄은 구역 이름 줄이다(예: "2주차").
        if (!rowHasFill && otherLabels === 0) continue;
        if (isLabelCell(cell)) found.push({ blockId: block.id, row: r + 1, col: c + 1, header: headerName(headCell), kind: "tangled" });
        else if (isLabelCell(row[0])) found.push({ blockId: block.id, row: r + 1, col: c + 1, header: headerName(headCell), kind: "blank" });
      }
    });
  }
  return found;
};

/** 양식에 보이는 모든 글(칸 글·칸 이름·안내·문단). */
const formText = (draft) => {
  const parts = [String(draft?.title || "")];
  const walk = (value, key) => {
    if (typeof value === "string") {
      if (["text", "name", "placeholder", "title", "timeRangeDisplayText"].includes(key)) parts.push(value);
      return;
    }
    if (Array.isArray(value)) value.forEach((v) => walk(v, key));
    else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, k);
  };
  walk(draft?.blocks, "");
  return parts.join("\n");
};

const hasCellType = (draft, type) => {
  let found = false;
  const walk = (value) => {
    if (found || !value || typeof value !== "object") return;
    if (Array.isArray(value)) return value.forEach(walk);
    if (value.type === type && "data" in value) found = true;
    else Object.values(value).forEach(walk);
  };
  walk(draft?.blocks);
  return found;
};

// 정해진 주기로 되풀이해 쓰는 양식. 누가, 어느 때 쓴 것인지 적을 칸이 있어야 모아 볼 수 있다.
const PERIODIC_FORM = /주간|매주|일일|매일|월간|매월|주차|weekly|daily/i;
const WHO_FIELD = /이름|성명|작성자|학번|담당자/;
// "작성자 확인용 별칭·기호"처럼 이름 대신 별칭을 적게 하면 누구 것인지 알아볼 수 없다. 개인정보 규칙을
// 이름 칸에까지 적용한 결과였다(2026-12-11 4차 측정: 주간 학습 계획서). 별칭만 있으면 이름 칸이 없는 것이다.
const ALIAS_ONLY = /별칭|기호|닉네임|가명|익명/;
const hasWhoField = (text) =>
  text
    .split("\n")
    .some((line) => WHO_FIELD.test(line) && !(ALIAS_ONLY.test(line) && !/이름|성명|학번/.test(line)));
const WHEN_FIELD = /주차|기간|날짜|일자|작성일|\d+\s*월|월\s*일|week|date/i;

/**
 * 만든 양식에서 바로 쓰기 어려운 곳.
 * - 이름 없는 입력 칸(unlabeledFormCells).
 * - 되풀이해 쓰는 양식에 작성자·기간 칸이 없음(2026-12-11 실측: 주간 학습 계획서에 이름·주차 칸 없음).
 * - 안내문이 '체크하라'는데 체크 칸이 없음(같은 실측: 안내문과 표가 어긋남).
 * @returns {{ kind: string, text: string }[]}
 */
// Altsis가 강의계획서 위에 수업 정보로 저절로 보여 주는 항목(과목·강의실·시간·학점·수강정원·개설자·교사).
const COURSE_INFO_LABEL = /^(과목명?|교과(?:\s*\/\s*과목)?|세부\s*과목|강의실|(?:수업|강의)\s*시간|시간|학점|단위\s*수|학기\s*단위\s*수|수강\s*(?:정원|인원)|정원|개설자|(?:담당\s*)?교사|담당자)$/;

/**
 * 강의계획서 초안에 수업 정보 칸을 다시 넣은 곳(#742). 양식에는 이 값을 불러오는 연결이 없어
 * 빈칸으로 남고, 교사가 이미 계획서 위에 나오는 값을 손으로 또 적게 된다.
 */
export const courseInfoLabels = (draft) => {
  if (!draft || draft.writeMode !== "create" || draft.formType !== "syllabus" || !Array.isArray(draft.blocks)) return [];
  const found = new Set();
  for (const block of draft.blocks) {
    const table = block?.type === "table" ? block.data?.table : null;
    if (!Array.isArray(table)) continue;
    for (const row of table) {
      for (const cell of row || []) {
        if (!isLabelCell(cell)) continue;
        const label = headerName(cell).replace(/[:：]$/, "").trim();
        if (COURSE_INFO_LABEL.test(label)) found.add(label);
      }
    }
  }
  return [...found];
};

/** 강의계획서에 수업 데이터 연결을 바란 요청이면, 수업 정보는 따로 연결하지 않아도 보인다는 사실을 알린다. */
export const syllabusCourseInfoNote = (formType, request) =>
  formType === "syllabus" && /(연결|불러|자동|실제\s*값|데이터)/.test(String(request || ""))
    ? "강의계획서는 과목·강의실·시간·학점·수강정원·교사를 수업마다 계획서 위에 저절로 보여 주고, 양식 칸에 이 값을 불러오는 연결은 없습니다. 그래서 양식에는 교사가 채울 칸을 넣었습니다."
    : "";

/** 강의계획서 양식 안에서 수업 값이 칸에 자동으로 들어간다고 읽히는 말. "계획서 위(쪽)"에 보인다고 밝힌 문장은 맞는 말이라 뺀다. */
const SYLLABUS_AUTO_CLAIM = /(?<!위(?:쪽)?에\s?[^.\n]{0,20})(자동|저절로)\s*(?:으로)?\s*(표시|불러|채워|입력|연결|들어)/;

export const formDraftProblems = (draft) => {
  if (!draft || draft.writeMode !== "create") return [];
  const problems = unlabeledFormCells(draft)
    .slice(0, 12)
    .map((c) => ({
      kind: "unlabeled",
      text: `블록 ${c.blockId} ${c.row}행 ${c.col}열${c.rowLabel ? `(「${c.rowLabel}」 줄)` : ""}은 무엇을 적는 칸인지 보이지 않습니다. 바로 왼쪽에 이름 칸이나 위에 머리 칸, 또는 placeholder를 두세요.`,
    }));
  const mismatches = headerColumnMismatches(draft);
  const tangled = mismatches.filter((m) => m.kind === "tangled");
  const blank = mismatches.filter((m) => m.kind === "blank");
  if (tangled.length) {
    const where = tangled.slice(0, 4).map((m) => `블록 ${m.blockId} ${m.row}행 ${m.col}열`).join(", ");
    problems.push({
      kind: "tangled",
      text: `머리가 「${tangled[0].header}」인 열은 쓰는 사람이 채우는 칸인데 ${where}에 글이 들어 있습니다. 다른 목록이 한 표에 섞였으면 표를 나누고, 그 열 칸은 checkbox나 input으로 두세요.`,
    });
  }
  if (blank.length) {
    const where = blank.slice(0, 4).map((m) => `블록 ${m.blockId} ${m.row}행 ${m.col}열`).join(", ");
    problems.push({
      kind: "blank",
      text: `머리가 「${blank[0].header}」인 열의 ${where}은 빈 글 칸이라 화면에서 적을 수 없습니다. 적는 칸은 input, 체크하는 칸은 checkbox로 두세요.`,
    });
  }
  const text = formText(draft);
  if (PERIODIC_FORM.test(text)) {
    if (!hasWhoField(text)) problems.push({ kind: "who", text: "되풀이해 쓰는 양식인데 누가 썼는지 적을 칸(이름·학번 등)이 없습니다. 별칭·기호가 아니라 이름 칸을 두세요." });
    if (!WHEN_FIELD.test(text)) problems.push({ kind: "when", text: "되풀이해 쓰는 양식인데 어느 때 것인지 적을 칸(주차·기간·날짜)이 없습니다." });
  }
  const courseInfo = courseInfoLabels(draft);
  if (courseInfo.length >= 2) {
    problems.push({
      kind: "courseInfo",
      text: `${courseInfo.slice(0, 6).map((l) => `「${l}」`).join(", ")} 칸은 Altsis가 수업마다 계획서 위에 저절로 보여 주는 수업 정보입니다. 양식에는 이 값을 불러오는 칸이 없어 빈칸으로 남으니 빼고, 교사가 채울 내용만 두세요.`,
    });
  }
  // 양식 안 안내문이 "수업 데이터에서 자동으로 표시됩니다"라고 적으면, 양식 칸에 값이 들어가는 것으로 읽힌다(#742 재검증).
  if (draft.formType === "syllabus" && SYLLABUS_AUTO_CLAIM.test(text)) {
    problems.push({
      kind: "autoClaim",
      text: "양식 안 안내문이 수업 정보가 자동으로 표시되거나 불러와진다고 적었습니다. 양식 칸에는 값이 들어가지 않습니다. 그 문장을 빼거나 「과목·강의실·시간·수강 인원은 계획서 위쪽 수업 정보에 따로 보입니다」처럼 어디에 보이는지 적으세요.",
    });
  }
  if (/체크\s*(하|해)|표시\s*(하|해)|✓|☑/.test(text) && !hasCellType(draft, "checkbox")) {
    problems.push({ kind: "guide", text: "안내문은 체크하라고 하는데 체크 칸(checkbox)이 없습니다. 칸을 두거나 안내문을 표에 맞게 고치세요." });
  }
  return problems;
};

/** 고쳐 쓰기 요청 한 단락. 문제가 없으면 "". */
export const formRepairRequest = (draft) => {
  const problems = formDraftProblems(draft);
  if (!problems.length) return "";
  return [
    "만든 양식을 다시 보세요. 아래가 걸립니다.",
    ...problems.map((p) => `- ${p.text}`),
    "안내 문장이 가리키는 칸(예: 이번 주 목표)이 양식에 실제로 있는지, 안내문과 표가 서로 맞는지도 확인하세요.",
    "고친 양식 전체를 같은 출력 형식(<<<JSON>>> … <<<END>>>)으로 다시 출력하세요.",
  ].join("\n");
};
