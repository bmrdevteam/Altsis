/**
 * Alter 검색 — 모델을 다시 부르기 전에 코드가 먼저 따져 보는 검사들.
 *
 * 다시 부르는 호출은 스키마 전체를 또 보낸다. 그래서 "다시 쓰면 나아질 때"만 부른다(2026-12-12 검색 토큰 줄이기).
 * - 0건: 조건 값이 데이터에 없을 때만 다시 쓴다. 값이 모두 있으면 진짜 0건이다.
 * - 보지 못한 표: 프롬프트에 DDL이 없던 표를 쓰면 그 표의 DDL만 더해 다시 쓴다.
 */

const LIKE_SPECIAL = /[.*+?^${}()|[\]\\]/g;

const likeToRegex = (pattern) =>
  new RegExp(
    `^${String(pattern)
      .replace(LIKE_SPECIAL, "\\$&")
      .replace(/%/g, ".*")
      .replace(/_/g, ".")}$`,
    "is"
  );

const unquote = (literal) => String(literal).slice(1, -1).replace(/''/g, "'");

const COMPARE =
  /(?:\b([A-Za-z_][A-Za-z0-9_]*)\s*\.\s*)?(?:"([^"]+)"|([A-Za-z_가-힣][A-Za-z0-9_가-힣]*))\s*(=|\bLIKE\b|\bIN\b)\s*(\(\s*'(?:[^']|'')*'(?:\s*,\s*'(?:[^']|'')*')*\s*\)|'(?:[^']|'')*')/gi;

const SQL_WORDS = new Set(["not", "and", "or", "where", "on", "having", "when", "then", "else"]);

/**
 * WHERE·ON의 문자열 비교(=, IN, LIKE)를 뽑는다. 숫자·열끼리 비교와 NOT은 뺀다.
 * @returns {Array<{ column: string, op: "="|"LIKE"|"IN", values: string[] }>}
 */
export const extractLiteralConditions = (sql) => {
  const text = String(sql || "").replace(/--[^\n]*/g, " ");
  const out = [];
  let m;
  COMPARE.lastIndex = 0;
  while ((m = COMPARE.exec(text))) {
    const column = m[2] || m[3];
    if (!column || SQL_WORDS.has(column.toLowerCase())) continue;
    const before = text.slice(Math.max(0, m.index - 5), m.index);
    if (/\bnot\s*$/i.test(before)) continue;
    const op = m[4].toUpperCase();
    const raw = m[5];
    const values = raw.startsWith("(")
      ? raw.match(/'(?:[^']|'')*'/g).map(unquote)
      : [unquote(raw)];
    out.push({ column, op, values });
  }
  return out;
};

const valuesOfColumn = (loaded, column) => {
  const values = new Set();
  let seen = false;
  for (const table of loaded || []) {
    const cols = table?.columns || [];
    if (!cols.includes(column)) continue;
    for (const row of table.rows || []) {
      seen = true;
      const v = row?.[column];
      if (v == null) continue;
      values.add(String(v).trim());
    }
  }
  return seen ? values : null;
};

const matches = (op, literal, values) => {
  if (op === "LIKE") {
    const re = likeToRegex(literal);
    for (const v of values) if (re.test(v)) return true;
    return false;
  }
  const want = String(literal).trim();
  if (values.has(want)) return true;
  const n = Number(want);
  if (want !== "" && Number.isFinite(n)) {
    for (const v of values) if (v !== "" && Number(v) === n) return true;
  }
  return false;
};

const charOverlap = (a, b) => {
  const set = new Set(String(a));
  let n = 0;
  for (const ch of String(b)) if (set.has(ch)) n += 1;
  return n / Math.max(String(a).length, String(b).length, 1);
};

/** 저장값 중 가까운 것. 값이 적으면 모두. */
export const nearestValues = (literal, values, limit = 8) => {
  const list = [...values].filter((v) => v !== "");
  if (list.length <= limit) return list.sort();
  const needle = String(literal).replace(/%/g, "");
  return list
    .map((v) => ({ v, score: charOverlap(needle, v) }))
    .sort((a, b) => b.score - a.score || a.v.localeCompare(b.v))
    .slice(0, limit)
    .map((x) => x.v);
};

/**
 * 0건일 때 데이터에 없는 조건 값. 열이 적재 표에 없거나 표가 비면 판단하지 않는다.
 * @param {string} sql
 * @param {Array<{ name: string, columns: string[], rows: object[] }>} loaded
 * @returns {Array<{ column: string, op: string, value: string, nearest: string[] }>}
 */
export const findMissingLiterals = (sql, loaded) => {
  const missing = [];
  for (const cond of extractLiteralConditions(sql)) {
    const values = valuesOfColumn(loaded, cond.column);
    if (!values) continue;
    for (const value of cond.values) {
      if (matches(cond.op, value, values)) continue;
      missing.push({ column: cond.column, op: cond.op, value, nearest: nearestValues(value, values) });
    }
  }
  return missing;
};

export const formatMissingLiterals = (missing) =>
  (missing || [])
    .map(
      (m) =>
        `- ${m.column} ${m.op} '${m.value}' → 저장값에 없음. 실제 값: ${
          m.nearest.length ? m.nearest.join(", ") : "(없음)"
        }`
    )
    .join("\n");

/** SQL이 프롬프트에서 DDL을 보지 못한 표를 쓰는가. */
export const unseenTables = (referenced, shownNames) => {
  const shown = new Set(shownNames || []);
  return (referenced || []).filter((name) => !shown.has(name));
};

/** 모델이 SQL 대신 `NEED: 표이름, 표이름`으로 표를 청한 경우. */
export const parseNeededTables = (text, allowedNames) => {
  const m = String(text || "").match(/NEED\s*:\s*([^\n`]+)/i);
  if (!m) return [];
  const allowed = new Set(allowedNames || []);
  return m[1]
    .split(/[,\s]+/)
    .map((s) => s.replace(/^["'`]|["'`]$/g, "").trim())
    .filter((name) => allowed.has(name));
};

const cell = (value) => {
  if (value == null) return "";
  return String(value).replace(/[\t\r\n]+/g, " ").trim();
};

/**
 * 결과를 탭 구분 표 글로. 들여쓴 JSON은 행마다 열 이름을 되풀이해 같은 내용이 서너 배 길다.
 * @param {string[]} columns
 * @param {object[]} rows
 * @param {{ maxRows?: number, maxChars?: number, mask?: (s: string) => string }} opts
 */
export const formatRowsTable = (columns, rows, { maxRows = 24, maxChars = 6000, mask = (s) => s, header = (c) => c } = {}) => {
  const cols = (columns || []).map(String);
  const lines = [cols.map((c) => mask(cell(header(c)))).join("\t")];
  let used = lines[0].length;
  let shown = 0;
  for (const row of (rows || []).slice(0, maxRows)) {
    const line = cols.map((c) => mask(cell(row?.[c]))).join("\t");
    if (used + line.length + 1 > maxChars && shown > 0) break;
    lines.push(line);
    used += line.length + 1;
    shown += 1;
  }
  return { text: lines.join("\n"), shown };
};
