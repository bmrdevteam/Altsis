import { bookOfTables, CELL_TYPE, isBlankBook, newSheet, TBook, usedSize } from "./book";
import { blankBook, xlsxName } from "./bookFile";
import { namesIn, shiftFormula } from "./formula";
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
  expect(isBlankBook(blankBook("시트1"))).toBe(true);
});

test("끌어 채운 수식은 옮긴 만큼 주소가 밀린다", () => {
  expect(shiftFormula('A1+$B$2+"A1"', 1, 2)).toBe('C2+$B$2+"A1"');
  expect(shiftFormula("예산!A1+LOG10(B1)+합계A1", 1, 0)).toBe("예산!A2+LOG10(B2)+합계A1");
  expect(namesIn("=SUM(A1:B2)+단가*'내 표'!C3")).toEqual(["단가"]);
});

test("파일 이름에 못 쓰는 글자를 뺀다", () => {
  expect(xlsxName('1/2 "계획"', "시트")).toBe("1 2 계획.xlsx");
  expect(xlsxName("  ", "시트")).toBe("시트.xlsx");
});
