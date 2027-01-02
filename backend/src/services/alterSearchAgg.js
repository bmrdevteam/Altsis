/**
 * Alter 검색 — 결과 표 숫자 열을 서버가 합산해 요약에 넘긴다.
 * LLM이 표본을 다시 더하지 않게 한다.
 */

const UNIT_SUFFIX =
  /(?:시간|시수|학점|점|명|개|건|원|회|hours?|hrs?|pts?)$/i;

const SKIP_COL =
  /(^|_)(id|login|index|json)(_|$)|_id$|일자|기간|날짜|date|^start$|^end$|created|updated|^year$|^term$|학년도|^학기$|^학년$|student_grade|^grade$|entry_index/;

const NUMERIC_HINT =
  /시간|시수|점수|학점|횟수|인원|합계|총점|point|score|hour|credit|^count$|^sum$|^avg$|평균/;

const looksLikeYears = (nums) =>
  nums.length > 0 &&
  nums.every((n) => Number.isInteger(n) && n >= 1900 && n <= 2100);

const looksLikeIds = (nums) =>
  nums.length > 0 && nums.every((n) => Number.isInteger(n) && Math.abs(n) >= 100000);

const columnName = (col) => {
  if (typeof col === "string") return col;
  return String(col?.key || col?.label || "").trim();
};

/**
 * @param {unknown} value
 * @returns {number|null}
 */
export const parseNumericCell = (value) => {
  if (typeof value === "boolean") return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const stripped = raw.replace(/,/g, "").replace(UNIT_SUFFIX, "").trim();
  if (!/^-?\d+(\.\d+)?$/.test(stripped)) return null;
  const n = Number(stripped);
  return Number.isFinite(n) ? n : null;
};

/**
 * @param {number} n
 * @returns {string}
 */
export const formatAggNumber = (n) => {
  if (!Number.isFinite(n)) return "";
  const rounded = Math.round(n * 1000) / 1000;
  if (Object.is(rounded, -0)) return "0";
  return String(rounded);
};

/**
 * 한 대상(수업 등)의 인원·정원 칸이 대상마다 같은 값으로 여러 행에 되풀이되면(수강 행에 수업 정원을 붙인 표) 행을 그대로 더하면 안 된다.
 * 2학년 수강 32행에 수업 student_count를 붙여 더한 「수강 인원 합계 528명」이 답에 반드시 넣을 사실이 됐다(#2646).
 * 인원·정원 칸(_count·_limit)만 본다: 학점·점수는 행마다 더하는 값이다.
 */
const PER_ENTITY = /(_count|_limit)$/i;
const ENTITY_KEY = /(^id$|_id$|title$|_name$)/i;
const repeatedPerKey = (cols, rows, column) => {
  if (!PER_ENTITY.test(column)) return null;
  for (const key of cols.filter((name) => name !== column && ENTITY_KEY.test(name))) {
    const byKey = new Map();
    let consistent = true;
    for (const row of rows) {
      const k = row?.[key];
      const v = parseNumericCell(row?.[column]);
      if (k == null || v == null) continue;
      if (byKey.has(String(k)) && byKey.get(String(k)) !== v) { consistent = false; break; }
      byKey.set(String(k), v);
    }
    const filled = rows.filter((row) => row?.[key] != null && parseNumericCell(row?.[column]) != null).length;
    if (consistent && byKey.size && byKey.size < filled) return { key, keys: byKey.size, sum: [...byKey.values()].reduce((a, b) => a + b, 0) };
  }
  return null;
};

/**
 * @param {Array<string|{key?: string, label?: string}>} columns
 * @param {Array<Record<string, unknown>>} rows
 * @returns {Array<{column: string, count: number, skipped: number, sum: number, avg: number, min: number, max: number}>}
 */
export const summarizeNumericColumns = (columns, rows) => {
  const cols = (columns || []).map(columnName).filter(Boolean);
  const list = Array.isArray(rows) ? rows : [];
  const stats = [];
  for (const column of cols) {
    if (SKIP_COL.test(column)) continue;
    const nums = [];
    let empty = 0;
    for (const row of list) {
      const raw = row?.[column];
      if (raw == null || String(raw).trim() === "") {
        empty += 1;
        continue;
      }
      const n = parseNumericCell(raw);
      if (n != null) nums.push(n);
    }
    if (!nums.length) continue;
    const nonEmpty = list.length - empty;
    const ratio = nums.length / Math.max(nonEmpty, 1);
    const hinted = NUMERIC_HINT.test(column);
    if (!hinted && ratio < 0.6) continue;
    if (!hinted && looksLikeYears(nums)) continue;
    if (!hinted && looksLikeIds(nums)) continue;
    const repeated = repeatedPerKey(cols, list, column);
    const sum = repeated ? repeated.sum : nums.reduce((a, b) => a + b, 0);
    const count = repeated ? repeated.keys : nums.length;
    stats.push({
      column,
      count,
      skipped: Math.max(0, nonEmpty - nums.length),
      sum,
      avg: sum / count,
      min: Math.min(...nums),
      max: Math.max(...nums),
      ...(repeated ? { repeatedBy: repeated.key, rowSum: nums.reduce((a, b) => a + b, 0) } : {}),
    });
  }
  return stats;
};

// 합계 행을 가리키는 칸 값. 정규식 대신 낱말 목록(#870 래칫).
const TOTAL_WORDS = ["전체", "합계", "총계", "총합", "소계", "계", "합", "total", "sum", "all", "grand total", "subtotal"];

const isTotalWord = (value) => {
  const text = String(value ?? "").trim().toLowerCase();
  return TOTAL_WORDS.includes(text) || TOTAL_WORDS.some((word) => word.length > 1 && text.endsWith(` ${word}`));
};

const blankCell = (value) => value == null || String(value).trim() === "";

const sameNumber = (a, b) => Math.abs(a - b) < 1e-6;

/**
 * 결과 표에서 나머지 행의 합을 담은 「합계 행」을 떼어 낸다(#1402).
 * SQL이 ROLLUP·UNION으로 합계 행을 붙여 주면 서버 합산이 그 행까지 더해 두 배가 됐다
 * (2학년 반별 16·10명 + 전체 26명 → 「합계 52명」). 손으로 고치는 대신 모든 검색에 같은 판정을 쓴다.
 * 합계 행 판정(둘 다 맞아야 함):
 *  - 숫자가 아닌 칸이 비었거나 합계 낱말(전체·합계 등)이고, 그런 칸이 하나 이상 있다. 다른 칸은 나머지 행과 같은 값(묶은 학년 등).
 *  - 합을 내는 숫자 열 하나 이상에서 그 행 값이 나머지 행 합과 같다.
 * @param {Array<string|{key?: string, label?: string}>} columns
 * @param {Array<Record<string, unknown>>} rows
 * @returns {{ rows: Array<Record<string, unknown>>, totals: Array<Record<string, unknown>> }}
 */
export const splitTotalRows = (columns, rows) => {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length < 3) return { rows: list, totals: [] };
  const cols = (columns || []).map(columnName).filter(Boolean);
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const candidate = list[i];
    const others = list.filter((_, j) => j !== i);
    const numeric = summarizeNumericColumns(cols, others).map((stat) => stat.column);
    if (!numeric.length) continue;
    let marked = 0;
    const labelsFit = cols
      .filter((col) => !numeric.includes(col))
      .every((col) => {
        const value = candidate?.[col];
        if (blankCell(value) || isTotalWord(value)) {
          if (others.some((row) => !blankCell(row?.[col]) && !isTotalWord(row?.[col]))) marked += 1;
          return true;
        }
        return others.every((row) => String(row?.[col] ?? "").trim() === String(value).trim());
      });
    if (!labelsFit || !marked) continue;
    const sums = numeric.filter((col) => {
      const own = parseNumericCell(candidate?.[col]);
      if (own == null) return false;
      const parts = others.map((row) => parseNumericCell(row?.[col]));
      if (parts.some((n) => n == null)) return false;
      return sameNumber(own, parts.reduce((a, b) => a + b, 0));
    });
    if (sums.length) return { rows: others, totals: [candidate] };
  }
  return { rows: list, totals: [] };
};

/**
 * @param {ReturnType<typeof summarizeNumericColumns>} stats
 * @param {{ rowCount?: number, truncated?: boolean, totalRows?: number }} [meta]
 * @returns {string}
 */
export const formatAggregateNote = (stats, meta = {}) => {
  if (!stats?.length) return "";
  const lines = stats.map((s) => {
    const skip = s.skipped > 0 ? `, 숫자 아님 ${s.skipped}건` : "";
    const per = s.repeatedBy ? ` (같은 ${s.repeatedBy}마다 되풀이된 값이라 서로 다른 ${s.repeatedBy} ${s.count}개로 셈, 행을 그대로 더한 ${formatAggNumber(s.rowSum)}는 쓰지 마세요)` : "";
    return `- "${s.column}": 합=${formatAggNumber(s.sum)}${per}, 유효 ${s.count}건, 평균=${formatAggNumber(s.avg)}, 최소=${formatAggNumber(s.min)}, 최대=${formatAggNumber(s.max)}${skip}`;
  });
  const n = Number.isFinite(meta.rowCount) ? `${meta.rowCount}행 ` : "";
  const trunc = meta.truncated
    ? " 저장·표시가 잘린 경우 아래 합계는 저장된 행만 해당합니다."
    : "";
  const totalRows = meta.totalRows > 0
    ? ` 표 안의 합계 행 ${meta.totalRows}개(나머지 행을 더한 값)는 빼고 셌습니다. 그 행을 한 번 더 더하지 마세요.`
    : "";
  return `서버가 결과 표 ${n}전체에서 계산한 값입니다. 합·평균·건수는 아래 숫자만 쓰세요. 표본을 다시 더하거나 어림하지 마세요.${trunc}${totalRows}
${lines.join("\n")}`;
};

/**
 * @param {ReturnType<typeof summarizeNumericColumns>} stats
 * @returns {string}
 */
export const formatFallbackTotals = (stats) => {
  if (!stats?.length) return "";
  return ` ${stats
    .map((s) => `${s.column} 합계 ${formatAggNumber(s.sum)}`)
    .join(", ")}.`;
};

/**
 * 묶음 표에서 첫 열(묶은 값)이 비어 있는 행을 맨 뒤로 보낸다. 나머지 차례는 SQL 그대로.
 * SQL의 ORDER BY에서 NULL이 앞에 와 "학년 미기재"가 표 맨 위에 서곤 했다(2026-12-11 5·6차 측정에서 실행마다 위·아래가 바뀜).
 */
export const blankGroupsLast = (result) => {
  const rows = Array.isArray(result?.rows) ? result.rows : [];
  const key = Array.isArray(result?.columns) ? result.columns[0] : undefined;
  if (!key || rows.length < 2 || result.columns.length < 2) return result;
  const blank = (row) => row?.[key] == null || String(row[key]).trim() === "";
  if (!rows.some(blank) || rows.every(blank)) return result;
  return { ...result, rows: [...rows.filter((row) => !blank(row)), ...rows.filter(blank)] };
};
