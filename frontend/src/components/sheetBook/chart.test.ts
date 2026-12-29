import { bookOfTables, TBook, TBookChart, rangeName, rangeOfName, TBookRange } from "./book";
import { chartData, chartDataIn, insertInto, isByRow, moveRefs, rangeText, refsOfRange, ticksOf } from "./chart";
import { readChart } from "./xlsxCharts";
import { lostInXlsx } from "./xlsxLost";
import { readXlsx } from "./xlsxRead";
import { bookOfEngine, engineBook } from "./sheetResources";
import { writeXlsx } from "./xlsxWrite";
import { parseXml } from "./xml";

beforeAll(() => {
  const { CompressionStream, DecompressionStream } = require("stream/web");
  Object.assign(globalThis, { CompressionStream, DecompressionStream });
});

const area = (name: string) => rangeOfName(name) as TBookRange;
const refs = (rows: (string | number | null)[][], byRow?: boolean) => {
  const range = { startRow: 0, startColumn: 0, endRow: rows.length - 1, endColumn: rows[0].length - 1 };
  const { categories, series } = refsOfRange(range, (r, c) => rows[r][c] ?? null, byRow);
  return { names: categories && rangeName(categories), series: series.map(({ name, values }) => [name && typeof name !== "string" ? rangeName(name) : "", rangeName(values)]) };
};

test("표의 첫 줄과 첫 열이 이름이면 이름으로 쓴다", () => {
  expect(refs([["반", "국어", "수학"], ["1반", 80, 70], ["2반", 90, 60], ["3반", 85, 75]])).toEqual({ names: "A2:A4", series: [["B1", "B2:B4"], ["C1", "C2:C4"]] });
  // 이름 줄이 없는 표, 한 열, 한 줄
  expect(refs([["가", 1], ["나", 2]])).toEqual({ names: "A1:A2", series: [["", "B1:B2"]] });
  expect(refs([["점수"], [3], [4]])).toEqual({ names: undefined, series: [["A1", "A2:A3"]] });
  expect(refs([[1, 2, 3]])).toEqual({ names: undefined, series: [["", "A1:C1"]] });
  // 왼쪽 위가 비면 첫 줄이 연도여도, 이름 줄 아래에서 1씩 늘면 첫 열이 수여도 이름이다
  expect(refs([[null, 2025, 2026], ["입학", 30, 40], ["졸업", 25, 28], ["전학", 1, 2]]).names).toBe("A2:A4");
  expect(refs([["연도", "학생"], [2024, 100], [2025, 120], [2026, 130]])).toEqual({ names: "A2:A4", series: [["B1", "B2:B4"]] });
});

test("적은 쪽이 계열이 되고, 뒤집을 수 있다", () => {
  const rows = [["", "3월", "4월", "5월"], ["결석", 1, 2, 3]];
  expect(refs(rows)).toEqual({ names: "B1:D1", series: [["A2", "B2:D2"]] });
  expect(refs(rows, false).series).toHaveLength(3);
  expect(isByRow({ series: [{ values: area("B2:D2") }] })).toBe(true);
});

test("숨긴 줄은 그리지 않고, 숫자가 아닌 칸은 비운다", () => {
  const cells: Record<string, string | number> = { "0:0": "가", "1:0": "나", "2:0": "다", "0:1": 3, "1:1": 5, "2:1": "결시" };
  const data = chartData(
    { categories: area("A1:A3"), series: [{ name: "점수", values: area("B1:B3") }] },
    { cell: (r, c) => ({ value: cells[`${r}:${c}`], text: String(cells[`${r}:${c}`]) }), isHiddenRow: (r) => r === 1, isHiddenColumn: () => false },
  );
  expect(data).toEqual({ categories: ["가", "다"], series: [{ name: "점수", values: [3, null] }] });
});

test("눈금은 0을 품고 읽기 쉬운 수로 나눈다", () => {
  expect(ticksOf([12, 87])).toEqual([0, 20, 40, 60, 80, 100]);
  expect(ticksOf([-3, 4], 4)).toEqual([-4, -2, 0, 2, 4]);
  expect(ticksOf([0.1, 0.3])).toEqual([0, 0.1, 0.2, 0.3]);
  expect(ticksOf([])[0]).toBe(0);
});

const chart = (more: Partial<TBookChart> = {}): TBookChart => ({
  id: "s1c1", kind: "bar", title: "반별 <점수> & 평균", categories: area("A2:A3"),
  series: [{ name: area("B1"), values: area("B2:B3") }, { name: area("C1"), values: area("C2:C3"), color: "#112233" }],
  row: 1, column: 4, x: 10, y: 5, width: 480, height: 288, ...more,
});
const made = (charts: TBookChart[], where = "s1"): TBook => {
  const book = bookOfTables([{ name: "성적 '표'", rows: [["반", "국어", "수학"], ["1반", "80", "70"], ["2반", "90", "60.5"]] }, { name: "그림", rows: [["-"]] }], "시트1");
  book.sheets[where].charts = charts;
  return book;
};

test("모든 종류의 차트가 엑셀 파일을 거쳐도 그대로고, 사라진다고 하지 않는다", async () => {
  const kinds = ["bar", "barSide", "barStacked", "line", "area", "pie", "doughnut"] as const;
  const charts = kinds.map((kind, i) => chart({ kind, id: `s1c${i + 1}`, row: i * 12, title: i ? "" : "반별 <점수> & 평균", ...(kind === "pie" && { series: [{ name: "직접 적은 이름", values: area("B2:B3") }], categories: undefined }) }));
  // 원 차트는 조각마다 색이 달라 계열 색을 적지 않는다
  charts.filter(({ kind }) => kind === "pie" || kind === "doughnut").forEach(({ series }, i) => i && delete series[1].color);
  charts[6].series = [{ name: area("B1"), values: area("B2:B3") }];
  const bytes = await writeXlsx(made(charts));
  expect(await lostInXlsx(bytes)).toEqual([]);
  const read = (await readXlsx(bytes)).sheets.s1.charts!;
  expect(read.map(({ title, ...rest }) => rest)).toEqual(charts.map(({ title, ...rest }) => rest));
  expect(read[0].title).toBe("반별 <점수> & 평균");
});

test("다른 시트의 자료를 그리고, 그림과 함께 놓여도 된다", async () => {
  const book = made([chart({ sheet: "s1", id: "s2c1" })], "s2");
  book.sheets.s2.pictures = [{ id: "p1", src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", row: 0, column: 0, x: 0, y: 0, width: 20, height: 20 }];
  const read = await readXlsx(await writeXlsx(book));
  expect(read.sheets.s2.charts).toEqual(book.sheets.s2.charts);
  expect(read.sheets.s2.pictures).toHaveLength(1);
  expect(chartDataIn(read, read.sheets.s2, read.sheets.s2.charts![0])).toMatchObject({ categories: ["1반", "2반"], series: [{ name: "국어", values: [80, 90] }, { name: "수학", values: [70, 60.5] }] });
  // 자료가 있던 시트를 지우면 차트를 적지 않는다
  book.sheetOrder = ["s2"];
  expect((await readXlsx(await writeXlsx(book))).sheets.s1.charts).toBeUndefined();
});

test("엔진을 거쳐도 그대로다", () => {
  const book = made([chart()]);
  expect(bookOfEngine(engineBook(book)).sheets.s1.charts).toEqual(book.sheets.s1.charts);
});

test("가리키는 칸이 옮겨지면 따라가고, 없어진 계열은 뺀다", () => {
  const { id, row, column, x, y, width, height, ...source } = chart();
  expect(moveRefs(source, (range) => range)).toBe(source);
  const down = moveRefs(source, (range) => ({ ...range, startRow: range.startRow + 2, endRow: range.endRow + 2 }));
  expect(rangeText(down)).toBe("A3:C5");
  expect(moveRefs(source, (range) => (range.startColumn === 2 ? null : range)).series).toHaveLength(1);
});

test("줄을 끼우면 앞은 밀리고 가운데와 끝의 뒤는 늘어난다", () => {
  const after = (at: number, isAfter = false) => rangeName(insertInto(area("A2:A4"), true, at, 1, isAfter));
  expect([after(0), after(1), after(2), after(4), after(4, true), after(5, true)]).toEqual(["A3:A5", "A3:A5", "A2:A5", "A2:A4", "A2:A5", "A2:A4"]);
  // 이름 열의 옆에 넣은 열은 이름이 아니다
  expect(rangeName(insertInto(area("A2:A4"), false, 1, 1, true))).toBe("A2:A4");
});

test("옮길 수 없는 차트는 읽지 않는다", () => {
  const xml = (plot: string, ref = "표!$B$2:$B$3") => `<c:chartSpace><c:chart><c:plotArea>${plot.replace("SER", `<c:ser><c:val><c:numRef><c:f>${ref}</c:f></c:numRef></c:val></c:ser>`)}</c:plotArea></c:chart></c:chartSpace>`;
  const read = (text: string) => readChart(parseXml(text), new Map([["표", "s1"]]), "s1");
  expect(read(xml("<c:lineChart>SER</c:lineChart>"))).toEqual({ kind: "line", title: "", series: [{ values: area("B2:B3") }] });
  expect(read(xml("<c:scatterChart>SER</c:scatterChart>"))).toBeNull();
  expect(read(xml("<c:barChart>SER</c:barChart><c:lineChart>SER</c:lineChart>"))).toBeNull();
  expect(read(xml('<c:barChart><c:grouping val="percentStacked"/>SER</c:barChart>'))).toBeNull();
  expect(read(xml("<c:lineChart>SER</c:lineChart>", "없는시트!$B$2:$B$3"))).toBeNull();
  expect(read(xml("<c:lineChart>SER</c:lineChart>", "(표!$B$2,표!$B$4)"))).toBeNull();
});
