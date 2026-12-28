import { bookOfTables, CELL_TYPE, isBlankBook, newSheet, TBook, TConditionRule, usedSize } from "./book";
import { namesIn, shiftFormula } from "./formula";
import { lostInXlsx } from "./xlsxLost";
import { readXlsx } from "./xlsxRead";
import { writeXlsx } from "./xlsxWrite";
import { packZip } from "./zip";

// 브라우저에 있는 압축 풀개를 Node의 것으로 채운다(jsdom에는 없다)
beforeAll(() => {
  const { CompressionStream, DecompressionStream } = require("stream/web");
  Object.assign(globalThis, { CompressionStream, DecompressionStream });
});

const reopen = async (book: TBook) => readXlsx(await writeXlsx(book));
const cellOf = (book: TBook, row: number, col: number, at = 0) => book.sheets[book.sheetOrder[at]].cellData[row]?.[col];

test("값·수식·서식·합친 칸·너비·고정 줄이 파일을 거쳐도 그대로다", async () => {
  const sheet = {
    ...newSheet("s1", "예산 & <계획>", {
      0: { 0: { v: "항목", t: CELL_TYPE.string, s: "head" }, 1: { v: "금액", t: CELL_TYPE.string } },
      1: { 0: { v: "간식", t: CELL_TYPE.string }, 1: { v: 3000, t: CELL_TYPE.number, s: "won" } },
      2: { 0: { v: "합계", t: CELL_TYPE.string }, 1: { v: 3000, t: CELL_TYPE.number, f: "=SUM(B2:B2)" } },
      3: { 0: { v: 1, t: CELL_TYPE.boolean } },
    }),
    mergeData: [{ startRow: 3, endRow: 3, startColumn: 0, endColumn: 1 }],
    columnData: { 0: { w: 160 } },
    freeze: { xSplit: 0, ySplit: 1, startRow: 1, startColumn: -1 },
  };
  const book: TBook = {
    id: "book",
    sheetOrder: ["s1"],
    sheets: { s1: sheet },
    styles: { head: { bl: 1, bg: { rgb: "#ffeeaa" }, ht: 2 }, won: { n: { pattern: "#,##0" } } },
  };
  const back = await reopen(book);
  const [first] = back.sheetOrder.map((id) => back.sheets[id]);
  expect(first.name).toBe("예산 & <계획>");
  expect(cellOf(back, 1, 1)?.v).toBe(3000);
  expect(cellOf(back, 2, 1)).toMatchObject({ f: "=SUM(B2:B2)", v: 3000 });
  expect(back.styles[cellOf(back, 0, 0)?.s as string]).toMatchObject({ bl: 1, ht: 2, bg: { rgb: expect.stringMatching(/^#ffeeaa$/i) } });
  expect(back.styles[cellOf(back, 1, 1)?.s as string]).toMatchObject({ n: { pattern: "#,##0" } });
  expect(first.mergeData).toEqual([{ startRow: 3, endRow: 3, startColumn: 0, endColumn: 1 }]);
  expect(Math.round(first.columnData[0].w ?? 0)).toBe(160);
  expect(first.freeze).toMatchObject({ ySplit: 1 });
});

test("같은 내용이면 같은 파일이 나온다", async () => {
  const book = bookOfTables([{ name: "표", rows: [["가", "1"]] }], "시트1");
  expect(Array.from(await writeXlsx(book))).toEqual(Array.from(await writeXlsx(book)));
});

test("엑셀이 아닌 파일은 거절한다", async () => {
  await expect(readXlsx(new TextEncoder().encode("엑셀 아님"))).rejects.toThrow("ZIP_INVALID");
  await expect(readXlsx(await packZip([{ name: "a.txt", text: "글" }]))).rejects.toThrow("XLSX_INVALID");
});

test("글 표를 시트로: 수는 수로, 앞자리 0은 글자로 넣는다", () => {
  const book = bookOfTables([{ name: "명단", rows: [["학번", "점수"], ["0301", "1,250"]] }], "시트1");
  expect(cellOf(book, 1, 0)).toEqual({ v: "0301", t: CELL_TYPE.string });
  expect(cellOf(book, 1, 1)).toEqual({ v: 1250, t: CELL_TYPE.number });
  expect(usedSize(book.sheets.s1)).toEqual({ rows: 2, columns: 2 });
  expect(isBlankBook(bookOfTables([], "시트1"))).toBe(true);
});

test("끌어 채운 수식은 옮긴 만큼 주소가 밀린다", () => {
  expect(shiftFormula('A1+$B$2+"A1"', 1, 2)).toBe('C2+$B$2+"A1"');
  expect(shiftFormula("예산!A1+LOG10(B1)+합계A1", 1, 0)).toBe("예산!A2+LOG10(B2)+합계A1");
  expect(shiftFormula("SUM(B:B)/COUNTA($A:C)", 3, 1)).toBe("SUM(C:C)/COUNTA($A:D)");
  expect(shiftFormula("SUM(1:$2)+SUM('반 A:A'!A:A)+SUM(B$1:B4)", 1, 1)).toBe("SUM(2:$2)+SUM('반 A:A'!B:B)+SUM(C$1:C5)");
  expect(shiftFormula("A1+B:B", -1, 0)).toBe("#REF!+B:B");
  expect(namesIn("=SUM(A1:B2)+단가*'내 표'!C3")).toEqual(["단가"]);
});

/** 시트 한 장짜리 엑셀 파일. extra로 다른 파일을 더하거나 덮는다. */
const xlsxOf = (sheet: string, { names = "", styles = "", extra = [] as { name: string; text: string }[] } = {}) => {
  const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  return packZip([
    { name: "xl/workbook.xml", text: `<workbook xmlns:r="r"><sheets><sheet name="표" sheetId="1" r:id="a"/></sheets><definedNames>${names}</definedNames></workbook>` },
    {
      name: "xl/_rels/workbook.xml.rels",
      text: `<Relationships><Relationship Id="a" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="b" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    },
    { name: "xl/styles.xml", text: `<styleSheet><fonts><font><sz val="10"/><name val="굴림"/></font></fonts><cellXfs><xf fontId="0"/>${styles}</cellXfs></styleSheet>` },
    { name: "xl/worksheets/sheet1.xml", text: `<worksheet>${sheet}</worksheet>` },
    ...extra,
  ]);
};

describe("편집하면 사라지는 것", () => {
  const cells = (inside: string) => `<sheetData><row r="1">${inside}</row></sheetData>`;

  test("읽어서 다시 적는 것만 있으면 없다고 한다. 우리가 적은 파일도 그렇다", async () => {
    const file = await xlsxOf(`<cols><col min="1" max="1" width="9"/></cols>${cells('<c r="A1"><f>SUM(B1:C1)</f><v>3</v></c>')}<mergeCells><mergeCell ref="B2:C2"/></mergeCells><sheetProtection/><pageMargins left="1"/>`);
    expect(await lostInXlsx(file)).toEqual([]);
    expect(await lostInXlsx(await writeXlsx(await readXlsx(file)))).toEqual([]);
  });

  test("차트·댓글·데이터 막대를 세고, 처음 보는 것은 「확인하지 못한 것」으로 센다", async () => {
    const part = (name: string, text = "<a/>") => ({ name, text });
    const file = await xlsxOf(`${cells("")}<conditionalFormatting sqref="A1"><cfRule type="dataBar" priority="1"/><cfRule type="duplicateValues" priority="2"/></conditionalFormatting><dataValidations><dataValidation type="list" sqref="A1"><formula1>단가</formula1></dataValidation><dataValidation sqref="A2"/></dataValidations><처음본것/>`, {
      names: '<definedName name="단가">표!$A$1</definedName>',
      extra: [
        part("xl/charts/chart1.xml"), part("xl/charts/chart2.xml"), part("xl/charts/colors1.xml"), part("xl/comments1.xml", "<comments/>"), part("xl/threadedComments/threadedComment1.xml", "<ThreadedComments><threadedComment ref='A1'/></ThreadedComments>"),
        part("xl/drawings/drawing1.xml", "<xdr:wsDr><xdr:pic><a/></xdr:pic></xdr:wsDr>"), part("xl/model/item.data"), part("docProps/app.xml"),
      ],
    });
    expect(await lostInXlsx(file)).toEqual([
      { kind: "chart", count: 2 }, { kind: "picture", count: 1 }, { kind: "memo", count: 1 }, { kind: "condition", count: 1 }, { kind: "validation", count: 1 }, { kind: "name", count: 1 }, { kind: "other", count: 2 },
    ]);
  });

  test("이름·표·다른 파일을 쓰는 수식은 값으로 남고, 끌어 채운 칸까지 센다", async () => {
    const inside =
      '<c r="A1"><f>단가*2</f><v>6</v></c><c r="B1"><f t="shared" si="0" ref="B1:C1">[1]표!A1</f><v>7</v></c><c r="C1"><f t="shared" si="0"/><v>8</v></c><c r="D1"><f>"[글]"&amp;A1</f><v>9</v></c>';
    const file = await xlsxOf(cells(inside), { names: '<definedName name="단가">표!$A$1</definedName>' });
    expect(await lostInXlsx(file)).toEqual([{ kind: "formula", count: 3 }, { kind: "name", count: 1 }]);
    const book = await readXlsx(file);
    expect([0, 1, 2, 3].map((c) => [cellOf(book, 0, c)?.v, cellOf(book, 0, c)?.f])).toEqual([[6, undefined], [7, undefined], [8, undefined], [9, '="[글]"&A1']]);
  });
});

describe("필터와 조건부 색", () => {
  const STYLE = { bg: { rgb: "#ffc7ce" }, cl: { rgb: "#9c0006" } };
  const highlight = { type: "highlightCell" as const, style: STYLE };
  const at = { startRow: 1, endRow: 3, startColumn: 1, endColumn: 2 };
  const withSheet = (own: Partial<TBook["sheets"][string]>) => {
    const book = bookOfTables([{ name: "표", rows: [["", "이름", "점수"], ["", "가", "1"], ["", "나", "2"], ["", "다", "3"]] }], "시트1");
    Object.assign(book.sheets.s1, own);
    return book;
  };
  const firstOf = (book: TBook) => book.sheets[book.sheetOrder[0]];

  test("거른 조건과 걸러진 줄이 파일을 거쳐도 그대로고, 사람이 숨긴 줄과 섞이지 않는다", async () => {
    const filter = {
      ref: { startRow: 0, endRow: 3, startColumn: 1, endColumn: 2 },
      filterColumns: [
        { colId: 1, filters: { filters: ["나", "a<b"] } },
        { colId: 2, customFilters: { and: 1 as const, customFilters: [{ val: 1, operator: "greaterThan" }, { val: "*x" }] } },
      ],
      cachedFilteredOut: [1, 3],
    };
    const file = await writeXlsx(withSheet({ filter }));
    const back = firstOf(await readXlsx(file));
    expect(back.filter).toEqual(filter);
    expect(back.rowData?.[1]?.hd).toBeUndefined();
    expect(await lostInXlsx(file)).toEqual([]);
  });

  test("엑셀의 열 번호는 거르는 칸의 첫 열에서 세고, 모르는 조건은 알린다", async () => {
    const rows = '<sheetData><row r="1"/><row r="2" hidden="1"/><row r="3"/></sheetData>';
    const known = await xlsxOf(`${rows}<autoFilter ref="C1:D3"><filterColumn colId="1"><filters blank="1"/></filterColumn></autoFilter>`);
    expect(firstOf(await readXlsx(known)).filter).toMatchObject({ filterColumns: [{ colId: 3, filters: { blank: true } }], cachedFilteredOut: [1] });
    const unknown = await xlsxOf(`${rows}<autoFilter ref="C1:D3"><filterColumn colId="1"><colorFilter dxfId="0"/></filterColumn></autoFilter>`);
    expect(await lostInXlsx(unknown)).toEqual([{ kind: "filter", count: 1 }]);
    const { filter, rowData } = firstOf(await readXlsx(unknown));
    expect(filter).toEqual({ ref: { startRow: 0, endRow: 2, startColumn: 2, endColumn: 3 } });
    expect(rowData[1].hd).toBe(1);
  });

  test("조건부 색의 규칙이 차례까지 그대로 남는다", async () => {
    const rules: TConditionRule[] = [
      { ...highlight, subType: "number", operator: "greaterThan", value: 80 },
      { ...highlight, subType: "number", operator: "between", value: [1, 2] },
      { ...highlight, subType: "text", operator: "containsText", value: '가"<' },
      { ...highlight, subType: "text", operator: "equal", value: "가" },
      { ...highlight, subType: "duplicateValues" },
      { ...highlight, subType: "rank", value: 3, isBottom: false, isPercent: false },
      { ...highlight, subType: "average", operator: "lessThanOrEqual" },
      { ...highlight, subType: "formula", value: "=$C2>1" },
      { type: "colorScale", config: [{ index: 0, color: "#ffffff", value: { type: "min" } }, { index: 1, color: "#63be7b", value: { type: "percentile", value: 50 } }] },
    ];
    const conditions = rules.map((rule, i) => ({ cfId: `c${i + 1}`, ranges: [at], stopIfTrue: i === 0, rule }));
    const file = await writeXlsx(withSheet({ conditions }));
    expect(firstOf(await readXlsx(file)).conditions).toEqual(conditions);
    expect(await lostInXlsx(file)).toEqual([]);
  });
});

test("서식을 적지 않은 칸도 그 파일의 기본 글꼴로 남는다", async () => {
  const back = await reopen(await readXlsx(await xlsxOf('<sheetData><row r="1"><c r="A1"><v>1</v></c></row></sheetData>')));
  expect(back.styles[cellOf(back, 0, 0)?.s as string]).toMatchObject({ fs: 10, ff: "굴림" });
});
