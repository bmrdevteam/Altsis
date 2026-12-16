/**
 * Alter 검색 SQL을 별도 스레드에서 실행한다.
 *
 * sql.js는 동기로 돈다. 모델이 쓴 SELECT가 큰 교차 조인처럼 오래 걸리면 메인 스레드에서는
 * 서버 전체(다른 사용자의 요청·소켓)가 그동안 멈춘다. 이 스레드에서 돌리면 메인 스레드가
 * 시간 제한을 넘긴 실행을 끊을 수 있다(alterSearchSql.runSelect).
 *
 * 입력(workerData): { sql, tables, wasmModule }. wasmModule은 메인 스레드가 한 번 컴파일해 나눠 준 sql.js 모듈이다. sql은 메인 스레드에서 SELECT 검사와 LIMIT을 마친 문장이다.
 * 출력(message): { ok: true, result } 또는 { ok: false, message }.
 */
const { parentPort, workerData } = require("worker_threads");
const initSqlJs = require("sql.js");

const quoteIdent = (name) => `"${String(name).replace(/"/g, '""')}"`;

const inferType = (rows, col) => {
  for (const row of rows) {
    const v = row?.[col];
    if (typeof v === "number" && Number.isFinite(v)) return "REAL";
    if (typeof v === "boolean") return "INTEGER";
  }
  return "TEXT";
};

const bindValue = (v) => {
  if (v === null || v === undefined) return null;
  if (typeof v === "number" || typeof v === "boolean") return v;
  return String(v);
};

const loadTables = (db, tables) => {
  for (const table of tables) {
    const cols = (table.columns || []).filter(Boolean);
    if (!cols.length) continue;
    const rows = table.rows || [];
    const colDefs = cols.map((c) => `${quoteIdent(c)} ${inferType(rows, c)}`).join(", ");
    db.run(`CREATE TABLE ${quoteIdent(table.name)} (${colDefs})`);
    const insert = `INSERT INTO ${quoteIdent(table.name)} (${cols
      .map(quoteIdent)
      .join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`;
    const stmt = db.prepare(insert);
    for (const row of rows) {
      stmt.bind(cols.map((c) => bindValue(row[c])));
      stmt.step();
      stmt.reset();
    }
    stmt.free();
  }
};

const execute = async ({ sql, tables, wasmModule }) => {
  const SQL = await initSqlJs({
    instantiateWasm(imports, done) {
      WebAssembly.instantiate(wasmModule, imports).then((instance) => done(instance));
      return {};
    },
  });
  const db = new SQL.Database();
  try {
    loadTables(db, tables || []);
    const result = db.exec(sql);
    if (!result.length) return { columns: [], rows: [], rowCount: 0 };
    const columns = result[0].columns || [];
    const rows = (result[0].values || []).map((vals) => {
      const obj = {};
      columns.forEach((col, i) => {
        obj[col] = vals[i];
      });
      return obj;
    });
    return { columns, rows, rowCount: rows.length };
  } finally {
    db.close();
  }
};

execute(workerData).then(
  (result) => parentPort.postMessage({ ok: true, result }),
  (error) => parentPort.postMessage({ ok: false, message: String(error?.message || error) })
);
