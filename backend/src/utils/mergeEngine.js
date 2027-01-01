/**
 * MergeEngine v2 (stable core)
 * @description Alt Docs 머지 — 안정 코어만 지원
 *
 * 문법:
 *   {{#sheet 시트명}}
 *   {{변수}} {{변수|date:YYYY.MM.DD}} {{변수|number:,}}
 *   {{_respondentName}} {{_respondentId}} {{_submittedAt}} {{_updatedAt}} {{_count}} {{_index}}
 *   {{결재.교장}} {{학생.학년·반}} {{물품.금액|sum}} — 답 안의 값(mergeValue.js). 표의 열과 거르기에도 쓴다
 *   {{#filter …}} {{#sort …}}
 *   {{#table col1, col2, ...}}
 *   {{#each}}...{{/each}}
 *   {{#timetable date=날짜필드 period=교시필드}}칸템플릿{{/timetable}}
 *
 * 제거됨 (런타임 strip): {{#form}}, {{#input}}, {{#if}}, {{#group}}, {{#sum|avg|min|max|unique}}
 */

import {
  buildTimetableSlots,
  buildWeekGrid,
  parseTimetableAttrs,
  weekDates,
} from "./timetableSlots.js";
import { isDatePart, partOf, rowWord, sharedPipe, splitMergeName } from "./mergeValue.js";
import { createBudget, isSpent, spend } from "./mergeBudget.js";
import { firstMergeTag, replaceMergeBlocks, replaceMergeEach, replaceMergeTags, replaceMergeVariables } from "./mergeTags.js";
import { DEFAULT_TIME_ZONE, dateOnlyKey, zonedParts } from "./schoolTime.js";

export const MERGE_MAX_ROWS = 2000;
export const MERGE_MAX_OUTPUT = 1_000_000; // 1MB chars
/** 조건(#filter)·정렬(#sort)은 이만큼만 쓴다. */
const MAX_CONDITIONS = 100;

/**
 * @param {string} content
 * @returns {{ sheetName: string|null, body: string }}
 */
export function parseSheetDeclaration(content) {
  const tag = firstMergeTag(content, "sheet");
  if (!tag) return { sheetName: null, body: content };
  const sheetName = tag.arg.trim();
  const body = `${content.slice(0, tag.start)}${content.slice(tag.end).trimStart()}`.trim();
  return { sheetName, body };
}

/**
 * 미지원 문법 제거 (form/input/if/group/집계). if 블록은 내용 포함 전체 제거.
 * @returns {{ body: string, stripped: boolean }}
 */
export function stripUnsupportedMergeTags(body) {
  const gone = () => "";
  let result = replaceMergeTags(body, "form", gone, { eatSpace: true });
  result = replaceMergeTags(result, "input", gone);
  // if / else /if (비탐욕, 반복)
  for (let round = 0; round < 50; round += 1) {
    const next = replaceMergeBlocks(result, "if", gone);
    if (next === result) break;
    result = next;
  }
  result = replaceMergeBlocks(result, "group", gone);
  result = replaceMergeTags(result, "sum|avg|min|max|unique", gone);
  result = result.replaceAll("{{_groupValue}}", "").replaceAll("{{_groupCount}}", "");
  return { body: result, stripped: result !== body };
}

/**
 * @param {{ zone?: string }} [options] zone: 학교 시간대(date 파이프의 날짜·시각. 없으면 서울)
 * @returns {{ content: string, truncated: boolean, stripped: boolean }}
 */
export function renderMerge(body, rows, fields, { zone = DEFAULT_TIME_ZONE } = {}) {
  const { body: cleaned, stripped } = stripUnsupportedMergeTags(body);
  const labelMap = buildLabelMap(fields || []);
  let activeRows = Array.isArray(rows) ? [...rows] : [];
  let result = cleaned;
  // 나오는 글의 한도보다 긴 틀은 어차피 다 보이지 않는다
  let truncated = result.length > MERGE_MAX_OUTPUT;
  if (truncated) result = result.slice(0, MERGE_MAX_OUTPUT);
  const budget = createBudget(MERGE_MAX_OUTPUT);

  const { filters, body: afterFilter } = parseFilters(result);
  result = afterFilter;
  activeRows = applyFilters(activeRows, filters, labelMap);

  const { sorts, body: afterSort } = parseSorts(result);
  result = afterSort;
  activeRows = applySorts(activeRows, sorts, labelMap);

  if (activeRows.length > MERGE_MAX_ROWS) {
    activeRows = activeRows.slice(0, MERGE_MAX_ROWS);
    truncated = true;
  }

  result = result.replace(/\{\{_count\}\}/g, () => String(activeRows.length));

  result = processTables(result, activeRows, labelMap, budget);
  result = processEach(result, activeRows, labelMap, zone, budget);
  result = processTimetables(result, activeRows, fields || [], labelMap, zone, budget);

  if (activeRows.length > 0) {
    result = replaceVariables(result, activeRows[0], labelMap, undefined, zone);
  }

  if (result.length > MERGE_MAX_OUTPUT || isSpent(budget)) {
    result =
      result.slice(0, MERGE_MAX_OUTPUT) +
      "\n\n_(출력이 너무 길어 일부만 표시됩니다.)_";
    truncated = true;
  }

  return { content: result, truncated, stripped };
}

/**
 * 머지 실패 시 템플릿 태그 정리
 */
export function stripMergeTags(body) {
  const gone = () => "";
  let result = stripUnsupportedMergeTags(body).body;
  result = replaceMergeTags(result, "filter|sort", gone, { eatSpace: true });
  result = replaceMergeTags(result, "table", gone);
  result = replaceMergeEach(result, gone);
  result = replaceMergeBlocks(result, "timetable", gone);
  result = replaceMergeVariables(result, gone);
  return result.trim();
}

function buildLabelMap(fields) {
  const map = new Map();
  for (const field of fields) {
    map.set(field.label, field._id.toString());
  }
  return map;
}

const ROW_VALUES = ["_respondentName", "_respondentId", "_submittedAt", "_updatedAt"];
function getFieldValue(row, name, labelMap) {
  const label = rowWord(name, labelMap);
  if (ROW_VALUES.includes(label)) return row[label] || "";

  const found = splitMergeName(label, (one) => labelMap.has(one));
  const fieldId = found && labelMap.get(found.label);
  if (fieldId && row.data) {
    const val = row.data instanceof Map ? row.data.get(fieldId) : row.data[fieldId];
    return partOf(val, found.part) ?? "";
  }
  return "";
}

function stringifyValue(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "Y" : "N";
  if (typeof value !== "object") return String(value);

  if (Array.isArray(value)) return value.map((v) => stringifyValue(v)).join(", ");

  if (value.userName !== undefined) return value.userName;

  if (Array.isArray(value.steps)) return stringifyValue(value.steps);
  if (value.approver !== undefined) {
    const name = value.approver?.userName || "";
    const statusMap = { approved: "승인", rejected: "반려", pending: "대기" };
    const status = statusMap[value.status] || value.status || "";
    return status ? `${name} (${status})` : name;
  }

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** 날짜는 `dateOnlyKey`로(날짜만 담은 값은 그 날짜 그대로), 시각은 학교 시간대의 벽시계로 쓴다. */
function formatDate(value, fmt, zone) {
  if (!value) return "";
  const d = new Date(value);
  if (isNaN(d.getTime())) return String(value);

  const [y, m, day] = dateOnlyKey(d, zone).split("-");
  const clock = zonedParts(d, zone);
  const h = String(clock.hour).padStart(2, "0");
  const min = String(clock.minute).padStart(2, "0");
  const sec = String(clock.second).padStart(2, "0");

  if (!fmt) return `${y}-${m}-${day}`;

  return fmt
    .replace("YYYY", y)
    .replace("YY", y.slice(-2))
    .replace("MM", m)
    .replace("DD", day)
    .replace("HH", h)
    .replace("mm", min)
    .replace("ss", sec);
}

function formatNumber(value, fmt) {
  const num = Number(value);
  if (isNaN(num)) return String(value);

  if (fmt === ",") return num.toLocaleString("ko-KR");

  const decimals = parseInt(fmt, 10);
  if (!isNaN(decimals)) {
    return num.toFixed(decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  return num.toLocaleString("ko-KR");
}

function applyPipe(value, pipeExpr, zone) {
  const colonIdx = pipeExpr.indexOf(":");
  const name = (
    colonIdx >= 0 ? pipeExpr.substring(0, colonIdx) : pipeExpr
  ).trim();
  const arg = colonIdx >= 0 ? pipeExpr.substring(colonIdx + 1).trim() : "";

  switch (name) {
    case "date":
      return formatDate(value, arg, zone);
    case "number":
      return formatNumber(value, arg);
    default:
      return sharedPipe(value, name) ?? stringifyValue(value ?? "");
  }
}

function applyPipes(value, pipes, zone) {
  let result = value;
  for (const p of pipes) {
    result = applyPipe(result, p.trim(), zone);
  }
  return stringifyValue(result);
}

function parseCondition(expr) {
  const t = expr.trim();

  if (t.endsWith(" isEmpty")) {
    return { field: t.slice(0, -8).trim(), operator: "isEmpty", value: "" };
  }
  if (t.endsWith(" isNotEmpty")) {
    return { field: t.slice(0, -11).trim(), operator: "isNotEmpty", value: "" };
  }

  const ops = ["contains", "==", "!=", ">=", "<=", ">", "<"];
  for (const op of ops) {
    const idx = t.indexOf(` ${op} `);
    if (idx >= 0) {
      const field = t.substring(0, idx).trim();
      let value = t.substring(idx + op.length + 2).trim();
      if (value.startsWith('"') && value.endsWith('"'))
        value = value.slice(1, -1);
      return { field, operator: op, value };
    }
  }

  return null;
}

function evaluateCondition(leftValue, operator, rightValue) {
  const left = stringifyValue(leftValue ?? "");
  const right = stringifyValue(rightValue ?? "");

  switch (operator) {
    case "==":
      return left === right;
    case "!=":
      return left !== right;
    case ">":
      return Number(left) > Number(right);
    case "<":
      return Number(left) < Number(right);
    case ">=":
      return Number(left) >= Number(right);
    case "<=":
      return Number(left) <= Number(right);
    case "contains":
      return left.includes(right);
    case "isEmpty":
      return left === "";
    case "isNotEmpty":
      return left !== "";
    default:
      return false;
  }
}

function parseFilters(body) {
  const filters = [];
  const cleaned = replaceMergeTags(body, "filter", (expr) => {
    const cond = filters.length < MAX_CONDITIONS && parseCondition(expr);
    if (cond) filters.push(cond);
    return "";
  }, { eatSpace: true });
  return { filters, body: cleaned };
}

function applyFilters(rows, filters, labelMap) {
  if (filters.length === 0) return rows;
  return rows.filter((row) =>
    filters.every(({ field, operator, value }) =>
      evaluateCondition(getFieldValue(row, field, labelMap), operator, value)
    )
  );
}

function parseSorts(body) {
  const sorts = [];
  const cleaned = replaceMergeTags(body, "sort", (arg) => {
    const direction = /\s(asc|desc)$/.exec(arg)?.[1];
    if (!direction) return undefined;
    if (sorts.length < MAX_CONDITIONS) sorts.push({ field: arg.slice(0, -direction.length).trim(), direction });
    return "";
  }, { eatSpace: true });
  return { sorts, body: cleaned };
}

function applySorts(rows, sorts, labelMap) {
  if (sorts.length === 0) return rows;
  const sorted = [...rows];
  sorted.sort((a, b) => {
    for (const { field, direction } of sorts) {
      const va = getFieldValue(a, field, labelMap);
      const vb = getFieldValue(b, field, labelMap);
      const na = Number(va);
      const nb = Number(vb);
      const cmp =
        !isNaN(na) && !isNaN(nb)
          ? na - nb
          : stringifyValue(va).localeCompare(stringifyValue(vb), "ko");
      if (cmp !== 0) return direction === "desc" ? -cmp : cmp;
    }
    return 0;
  });
  return sorted;
}

function processTables(template, rows, labelMap, budget) {
  return replaceMergeTags(template, "table", (colList) => {
    if (isSpent(budget)) return "";
    const cols = colList.split(",").map((c) => c.trim());
    if (rows.length === 0) return "(데이터 없음)";

    const headers = cols.map((c) => {
      if (c === "_index") return "#";
      if (c === "_respondentName") return "응답자";
      if (c === "_respondentId") return "ID";
      if (c === "_submittedAt") return "제출일";
      if (c === "_updatedAt") return "수정일";
      return c;
    });
    let table = "| " + headers.join(" | ") + " |\n";
    table += "| " + cols.map(() => "---").join(" | ") + " |\n";

    for (const [idx, row] of rows.entries()) {
      if (isSpent(budget)) break;
      const cells = cols.map((col) => {
        if (col === "_index") return String(idx + 1);
        return stringifyValue(getFieldValue(row, col, labelMap));
      });
      table += spend(budget, colList.length, "| " + cells.join(" | ") + " |\n");
    }

    return table;
  });
}

function processEach(template, rows, labelMap, zone, budget) {
  return replaceMergeEach(template, (inner) => {
    const rendered = [];
    for (const [idx, row] of rows.entries()) {
      if (isSpent(budget)) break;
      rendered.push(spend(budget, inner.length, replaceVariables(inner, row, labelMap, idx + 1, zone)));
    }
    return rendered.join("");
  });
}

/**
 * {{#timetable date=날짜 period=시간표 week=YYYY-MM-DD days=월,화,수}}
 * 칸템플릿
 * {{/timetable}}
 */
function processTimetables(template, rows, fields, labelMap, zone, budget) {
  return replaceMergeBlocks(
    template,
    "timetable",
    (attrStr, cellTemplate) => {
      if (isSpent(budget)) return "";
      const attrs = parseTimetableAttrs(attrStr);
      const { slots, error, periodOrder } = buildTimetableSlots(rows, fields, {
        dateLabel: attrs.dateLabel,
        periodLabel: attrs.periodLabel,
        zone,
      });
      if (error) {
        return `_(시간표: ${error})_`;
      }
      if (slots.length === 0) {
        return "_(시간표: 표시할 데이터가 없습니다.)_";
      }

      const weeks = attrs.weekStart
        ? [attrs.weekStart]
        : [...new Set(slots.map((s) => s.weekStart).filter(Boolean))].sort();

      if (weeks.length === 0) {
        return "_(시간표: 유효한 날짜가 없습니다.)_";
      }

      return weeks
        .map((week) => {
          if (isSpent(budget)) return "";
          const { dayCols, grid } = buildWeekGrid(
            slots,
            periodOrder,
            week,
            attrs.dayIndexes
          );
          return renderTimetableMarkdown(week, dayCols, grid, cellTemplate.trim(), labelMap, zone, budget);
        })
        .join("\n\n");
    }
  );
}

function renderTimetableMarkdown(weekStart, dayCols, grid, cellTemplate, labelMap, zone, budget) {
  const dates = weekDates(weekStart);
  const end = dates[6] || weekStart;
  let md = `**주간 시간표** (${weekStart} ~ ${end})\n\n`;

  const headers = ["교시", ...dayCols.map((c) => `${c.label}${c.date ? ` ${c.date.slice(5)}` : ""}`)];
  md += "| " + headers.join(" | ") + " |\n";
  md += "| " + headers.map(() => "---").join(" | ") + " |\n";

  for (const row of grid) {
    if (isSpent(budget)) break;
    const cells = row.cells.map((slotList) => {
      if (!slotList.length) return "";
      return slotList
        .map((slot) => {
          if (isSpent(budget)) return "";
          const rendered = spend(budget, cellTemplate.length, replaceVariables(cellTemplate, slot.row, labelMap, undefined, zone));
          // markdown table: escape pipes / collapse newlines
          return rendered
            .replace(/\|/g, "\\|")
            .replace(/\r?\n+/g, "<br>");
        })
        .join("<br>---<br>");
    });
    const period = String(row.period).replace(/\|/g, "\\|");
    md += "| " + [period, ...cells].join(" | ") + " |\n";
    budget.output -= period.length + cells.length * 3; // 빈 칸만 있는 줄도 센다
  }

  return md;
}

function replaceVariables(template, row, labelMap, index, zone) {
  return replaceMergeVariables(template, (varExpr) => {
    const parts = varExpr.split("|");
    const varName = rowWord(parts[0].trim(), labelMap);

    if (varName.startsWith("#") || varName.startsWith("/")) return undefined;

    if (varName === "_index") {
      const val = index != null ? String(index) : "";
      return parts.length > 1 ? applyPipes(val, parts.slice(1), zone) : val;
    }

    const sysVars = [
      "_respondentName",
      "_respondentId",
      "_submittedAt",
      "_updatedAt",
    ];
    const found = splitMergeName(varName, (one) => labelMap.has(one));
    if (sysVars.includes(varName) || found) {
      const value = getFieldValue(row, varName, labelMap);
      if (found?.part && parts.length === 1 && typeof value === "string" && isDatePart(found.part)) return formatDate(value, "", zone);
      return parts.length > 1 ? applyPipes(value, parts.slice(1), zone) : stringifyValue(value);
    }

    return undefined;
  });
}
