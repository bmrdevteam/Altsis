/**
 * Alter 검색 스킬 — SELECT 게이트 + 인메모리 SQL (sql.js)
 *
 * 실행은 별도 스레드(alterSearchSqlWorker.cjs)에서 하고 시간 제한을 둔다. sql.js는 동기라서
 * 메인 스레드에서 오래 걸리는 SELECT를 돌리면 서버 전체가 그동안 멈췄다.
 */

import { createRequire } from "module";
import { existsSync, readFileSync } from "fs";
import { dirname, join } from "path";
import { Worker } from "worker_threads";
import { DEFAULT_TIME_ZONE, dateOnlyKey, zonedParts } from "../utils/schoolTime.js";

export const SEARCH_RESULT_CAP = 10000;
export const SEARCH_STORE_CAP = 10000;
export const SEARCH_TABLE_ROW_CAP = 10000;
const two = (n) => String(n).padStart(2, "0");
/**
 * 표의 시각 칸: 학교 시각 「2026-12-19 04:45」(시간대를 저장하지 않은 학원은 서울 — 글자가 전과 같다).
 * 글자로 정렬해도 시간 순이다(String(Date)는 요일부터라 「최신순」이 틀렸다, #1873).
 */
export const searchTimeText = (value, zone = DEFAULT_TIME_ZONE) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return value ? String(value) : "";
  const p = zonedParts(date, zone);
  return `${p.year}-${two(p.month)}-${two(p.day)} ${two(p.hour)}:${two(p.minute)}`;
};
/**
 * 일정 표의 시작·끝: 시각이 있는 일정은 순간이라 학교 시각으로, 종일 일정은 Date에 담긴 날짜라 날짜만(「2026-12-24」) 적는다.
 * String(Date)로 적던 때는 서버 OS 시간대에 기댔고 요일부터 적혀 글자 정렬이 시간 순이 아니었다.
 */
export const searchEventTimeText = (value, isAllDay, zone = DEFAULT_TIME_ZONE) => {
  const date = value ? new Date(value) : null;
  if (!isAllDay || !date || Number.isNaN(date.getTime())) return searchTimeText(value, zone);
  return dateOnlyKey(date, zone);
};
const KOREA_TIME_COLUMN = "시각(한국)";
/** 칸 설명의 「시각(한국)」을 그 학교 시간대로 적은 판. 서울은 받은 칸 그대로다(모델에 가는 글자가 전과 같다). */
export const searchTimeColumns = (columns, zone = DEFAULT_TIME_ZONE) =>
  zone === DEFAULT_TIME_ZONE ? columns : columns.map((col) => (String(col.comment || "").includes(KOREA_TIME_COLUMN) ? { ...col, comment: col.comment.replace(KOREA_TIME_COLUMN, `시각(학교 시간 ${zone})`) } : col));
/** 표 올리기와 SELECT 실행을 합친 시간 한도. 넘기면 실행 스레드를 끊는다. */
export const SEARCH_SQL_TIMEOUT_MS = 10000;
export const SEARCH_SQL_TIMEOUT_MESSAGE =
  "검색이 너무 오래 걸려 멈췄습니다. 조건을 좁혀 다시 물어 주세요.";

const FORBIDDEN =
  /\b(insert|update|delete|drop|alter|create|attach|detach|pragma|replace|vacuum|reindex|analyze|grant|revoke|truncate|merge|copy|into|load_extension|sqlite_master|sqlite_temp)\b/i;

const resolveSqlJsWasm = () => {
  const require = createRequire(join(process.cwd(), "package.json"));
  const entry = require.resolve("sql.js");
  const nextToEntry = join(dirname(entry), "sql-wasm.wasm");
  const candidates = [
    nextToEntry,
    join(process.cwd(), "node_modules/sql.js/dist/sql-wasm.wasm"),
    join(process.cwd(), "backend/node_modules/sql.js/dist/sql-wasm.wasm"),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  throw new Error("sql.js wasm 파일을 찾을 수 없습니다.");
};

let wasmModulePromise = null;

/** sql.js wasm은 한 번만 컴파일하고 실행 스레드마다 나눠 준다. */
const loadWasmModule = () => {
  if (!wasmModulePromise) {
    wasmModulePromise = WebAssembly.compile(readFileSync(resolveSqlJsWasm())).catch((error) => {
      wasmModulePromise = null;
      throw error;
    });
  }
  return wasmModulePromise;
};

/** 실행 스레드 스크립트. 서버·테스트 모두 backend 폴더에서 돈다(sql.js wasm 경로와 같은 가정). */
const resolveWorkerScript = () => {
  const candidates = [
    join(process.cwd(), "src/services/alterSearchSqlWorker.cjs"),
    join(process.cwd(), "backend/src/services/alterSearchSqlWorker.cjs"),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  throw new Error("검색 실행 스크립트를 찾을 수 없습니다.");
};

export const stripSqlComments = (sql) =>
  String(sql || "")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--[^\n]*/g, " ")
    .trim();

/**
 * 단일 SELECT만 허용. DDL/DML·확장 함수는 거절.
 * @param {string} raw
 * @returns {string} 정규화된 SQL
 */
export const assertSelectOnly = (raw) => {
  const stripped = stripSqlComments(raw);
  if (!stripped) {
    const err = new Error("SQL이 비어 있습니다.");
    err.code = "SEARCH_SQL_INVALID";
    throw err;
  }
  const parts = stripped
    .split(";")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length !== 1) {
    const err = new Error("한 개의 SELECT만 실행할 수 있습니다.");
    err.code = "SEARCH_SQL_INVALID";
    throw err;
  }
  const sql = parts[0];
  if (!/^\s*select\b/i.test(sql)) {
    const err = new Error("SELECT 문만 사용할 수 있습니다.");
    err.code = "SEARCH_SQL_INVALID";
    throw err;
  }
  const withoutStrings = sql.replace(/'(?:''|[^'])*'/g, "''");
  if (FORBIDDEN.test(withoutStrings)) {
    const err = new Error("조회(SELECT) 외의 SQL은 사용할 수 없습니다.");
    err.code = "SEARCH_SQL_INVALID";
    throw err;
  }
  return sql;
};

/**
 * FROM/JOIN에 나온 식별자 중 허용 테이블만.
 * @param {string} sql
 * @param {string[]} allowedNames
 * @returns {string[]}
 */
export const extractReferencedTables = (sql, allowedNames) => {
  const allowed = new Set(allowedNames);
  const found = new Set();
  const re =
    /(?:from|join)\s+(?:"([^"]+)"|`([^`]+)`|([A-Za-z_][A-Za-z0-9_]*))/gi;
  let m;
  while ((m = re.exec(sql))) {
    const name = m[1] || m[2] || m[3];
    if (name && allowed.has(name)) found.add(name);
  }
  return [...found];
};

export const ensureLimit = (sql, cap = SEARCH_RESULT_CAP) => {
  const m = String(sql).match(/\blimit\s+(\d+)/i);
  if (!m) return `${sql} LIMIT ${cap}`;
  const n = Number(m[1]);
  if (Number.isFinite(n) && n > cap) {
    return String(sql).replace(/\blimit\s+\d+/i, `LIMIT ${cap}`);
  }
  return sql;
};

const sqlValue = (value) => {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "1" : "0";
  const text = String(value);
  return `'${text.replace(/'/g, "''")}'`;
};

const timeoutError = () => {
  const err = new Error(SEARCH_SQL_TIMEOUT_MESSAGE);
  err.code = "SEARCH_SQL_TIMEOUT";
  return err;
};

/**
 * 권한 필터된 테이블을 메모리 DB에 올리고 SELECT 실행.
 * SELECT 검사는 스레드를 띄우기 전에 한다. 실행 오류(없는 열 등)는 code 없이 메시지만 넘겨
 * 검색 흐름이 한 번 고쳐 쓰게 하고, 시간 초과는 SEARCH_SQL_TIMEOUT으로 끝낸다.
 * @param {string} sql
 * @param {Array<{ name: string, columns: string[], rows: Array<Record<string, unknown>> }>} tables
 * @param {{ timeoutMs?: number }} [options]
 */
export const runSelect = async (sql, tables, { timeoutMs = SEARCH_SQL_TIMEOUT_MS } = {}) => {
  const limited = ensureLimit(assertSelectOnly(sql));
  const wasmModule = await loadWasmModule();
  const worker = new Worker(resolveWorkerScript(), {
    workerData: { sql: limited, tables, wasmModule },
    resourceLimits: { maxOldGenerationSizeMb: 512 },
  });
  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(result);
    };
    const timer = setTimeout(() => {
      settle(timeoutError());
      worker.terminate().catch(() => {});
    }, timeoutMs);
    worker.once("message", (msg) => {
      if (msg?.ok) settle(null, msg.result);
      else settle(new Error(msg?.message || "SQL 실행에 실패했습니다."));
      worker.terminate().catch(() => {});
    });
    worker.once("error", (error) => settle(error));
    worker.once("exit", (code) => {
      if (!settled) settle(new Error(`검색 실행이 중단되었습니다(${code}).`));
    });
  });
};

/** 테스트에서 값 이스케이프만 필요할 때 */
export const _sqlValue = sqlValue;
