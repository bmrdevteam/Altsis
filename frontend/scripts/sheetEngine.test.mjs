/** 시트 초안을 실제 엔진(Univer)에 넣는다. 명령마다의 자세한 시험은 가짜 책상으로 한다(sheetDraft.test.ts). */
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { LocaleType, LogLevel, Univer } from "@univerjs/core";
import { FUniver } from "@univerjs/core/lib/facade";
import { UniverFormulaEnginePlugin } from "@univerjs/engine-formula";
import { UniverSheetsPlugin } from "@univerjs/sheets";
import { UniverSheetsFormulaPlugin } from "@univerjs/sheets-formula";
import "@univerjs/engine-formula/lib/facade";
import "@univerjs/sheets/lib/facade";
import "@univerjs/sheets-formula/lib/facade";

const { putOps } = await import(new URL("../src/components/sheetBook/sheetDesk.ts", import.meta.url));

let opened = null;
const open = (cellData = {}) => {
  const univer = new Univer({ logLevel: LogLevel.ERROR, locale: LocaleType.EN_US, locales: { [LocaleType.EN_US]: {} } });
  [UniverFormulaEnginePlugin, UniverSheetsPlugin, UniverSheetsFormulaPlugin].forEach((plugin) => univer.registerPlugin(plugin));
  const api = FUniver.newAPI(univer);
  const workbook = api.createWorkbook({
    id: "book",
    sheetOrder: ["s1"],
    sheets: { s1: { id: "s1", name: "시트1", rowCount: 20, columnCount: 8, cellData } },
    styles: {},
  });
  // 칸을 손으로 고치는 일은 화면 쪽 묶음에 있다.
  workbook.isCellEditing = () => false;
  opened = univer;
  return { workbook, put: (...ops) => putOps(univer, api, workbook, ops), dress: (style, ...ops) => putOps(univer, api, workbook, ops, style) };
};
afterEach(() => {
  opened?.dispose();
  opened = null;
});

const SIZE = [9, 6];
/** 칸마다 수식, 없으면 값 */
const look = (workbook) => {
  const range = workbook.getActiveSheet().getRange(0, 0, ...SIZE);
  const formulas = range.getFormulas();
  return range.getCellDataGrid().map((row, r) => row.map((cell, c) => formulas[r][c] || (cell?.v ?? "")));
};
const valuesOf = (workbook, column, rows) => {
  const grid = workbook.getActiveSheet().getRange(0, 0, ...SIZE).getCellDataGrid();
  return rows.map((row) => grid[row - 1][column]?.v ?? null);
};
const cells = (rows) =>
  Object.fromEntries(
    rows.map((row, r) => [r, Object.fromEntries(row.map((value, c) => [c, typeof value === "string" && value.startsWith("=") ? { f: value } : { v: value }]))])
  );
const BUDGET = [
  ["항목", "수량", "단가", "금액"],
  ["공책", 30, 1200, "=B2*C2"],
  ["비커", 8, 4500, "=B3*C3"],
  ["합계", "", "", "=SUM(D2:D3)"],
];

test("모양을 바꿔도 수식과 셈한 값이 남고, 되돌리기 한 번에 모두 없어진다", async () => {
  const { workbook, put } = open();
  const blank = look(workbook);
  const done = await put(
    { op: "set", at: "A1", rows: BUDGET, look: "table", total: true },
    { op: "format", range: "C2:D4", number: "#,##0" },
    { op: "freeze", rows: 1, columns: 0 }
  );
  assert.deepEqual(done, { count: 14, changed: 0, kept: 0, errors: [] });
  assert.deepEqual(valuesOf(workbook, 3, [2, 3, 4]), [36000, 36000, 72000]);
  assert.equal(workbook.getActiveSheet().getRange(3, 3).getFormula(), "=SUM(D2:D3)");
  const filled = look(workbook);
  workbook.undo();
  assert.deepEqual(look(workbook), blank);
  workbook.redo();
  assert.deepEqual(look(workbook), filled);
});

test("줄을 끼우고 채우고 정렬한 것도 되돌리기 한 번에 처음으로 돌아온다", async () => {
  const { workbook, put } = open(cells(BUDGET));
  const before = look(workbook);
  await put(
    { op: "insertRows", at: 3, count: 1 },
    { op: "set", at: "A3", rows: [["색지", 50, 300, "=B3*C3"]] },
    { op: "insertColumns", at: "E", count: 1 },
    { op: "set", at: "E1", rows: [["비율"]] },
    { op: "fill", range: "E2:E4", formula: "=D2/D$5" },
    { op: "sort", range: "A2:E4", by: [{ column: "D" }] },
    { op: "merge", range: "A7:C7" }
  );
  assert.deepEqual(valuesOf(workbook, 0, [2, 3, 4]), ["색지", "공책", "비커"]);
  assert.deepEqual(valuesOf(workbook, 3, [2, 3, 4, 5]), [15000, 36000, 36000, 87000]);
  assert.equal(workbook.getActiveSheet().getMergedRanges().length, 1);
  workbook.undo();
  assert.deepEqual(look(workbook), before);
  assert.equal(workbook.getActiveSheet().getMergedRanges().length, 0);
});

test("끌어 채워 나눠 쓴 수식도 모양을 바꾼 뒤 남는다", async () => {
  const shared = { 0: { 0: { v: 1 }, 1: { f: "=A1*2", si: "x" } }, 1: { 0: { v: 5 }, 1: { si: "x" } } };
  const { workbook, put } = open(shared);
  await put({ op: "format", range: "A1:B2", bold: true });
  assert.deepEqual(look(workbook).slice(0, 2).map((row) => row[1]), ["=A1*2", "=A2*2"]);
});

test("셈이 되지 않는 칸을 알리고, 새 시트에 쓴 것도 센다", async () => {
  const { workbook, put } = open(cells([[1, 0]]));
  assert.deepEqual((await put({ op: "set", at: "C1", rows: [["=A1/B1"]] })).errors, ["C1 #DIV/0!"]);
  const done = await put({ op: "sheet", name: "2학기" }, { op: "set", at: "A1", rows: [["합", "='시트1'!A1+1"]] });
  assert.equal(workbook.getActiveSheet().getSheetName(), "2학기");
  assert.deepEqual(valuesOf(workbook, 1, [1]), [2]);
  assert.deepEqual(done.errors, ["시트1 C1 #DIV/0!"]);
});

test("견본 스타일의 새 시트는 수식이 셈해지고, 되돌리기 한 번에 이름까지 돌아온다", async () => {
  const { LOOKS } = await import(new URL("../src/components/samples/looks.ts", import.meta.url));
  const { workbook, dress } = open();
  const blank = look(workbook);
  const page = {
    name: "장부",
    title: "동아리 장부",
    sub: "",
    columns: [{ label: "내용" }, { label: "금액", kind: "money" }],
    rows: [["공책", 1200], ["간식", 800]],
    total: ["합계", "=SUM(C$6:C$7)"],
  };
  const done = await dress(LOOKS.ink, { op: "rename", name: "장부" }, { op: "page", page });
  assert.deepEqual(done.errors, []);
  assert.deepEqual(valuesOf(workbook, 2, [5, 6, 7, 8]), ["금액", 1200, 800, 2000]);
  assert.equal(workbook.getActiveSheet().getSheetName(), "장부");
  workbook.undo();
  assert.deepEqual(look(workbook), blank);
  assert.equal(workbook.getActiveSheet().getSheetName(), "시트1");
});
