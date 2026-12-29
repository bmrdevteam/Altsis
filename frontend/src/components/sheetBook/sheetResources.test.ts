import { bookOfTables, TBook } from "./book";
import { bookOfEngine, engineBook } from "./sheetResources";

const at = (startRow: number, startColumn: number) => ({ startRow, startColumn, endRow: startRow, endColumn: startColumn });

test("시트에 딸린 것을 엔진에 넘겼다가 그대로 돌려받는다", () => {
  const book: TBook = bookOfTables([{ name: "신청", rows: [["이름"]] }, { name: "빈 시트", rows: [] }], "시트1");
  Object.assign(book.sheets.s1, {
    filter: { ref: at(0, 0) },
    validations: [{ uid: "v", ranges: [at(1, 1)], type: "list", formula1: "가,나" }],
    notes: [{ row: 2, column: 1, text: "메모" }],
    pictures: [{ id: "p", src: "data:image/png;base64,AA==", row: 1, column: 1, x: 10, y: 5, width: 200, height: 100, angle: 90 }],
    print: { landscape: true, lines: false },
  });
  const saved = engineBook(book);
  expect(saved.sheets.s1.notes).toBeUndefined();
  expect(bookOfEngine(JSON.parse(JSON.stringify(saved)))).toEqual(book);
});

test("그림을 놓을 두 칸을 줄과 열의 크기로 셈한다", () => {
  const book = bookOfTables([{ name: "표", rows: [] }], "시트1");
  Object.assign(book.sheets.s1, {
    columnData: { 1: { w: 50 }, 2: { hd: 1 } },
    pictures: [{ id: "p", src: "", row: 0, column: 1, x: 10, y: 0, width: 60, height: 30 }],
  });
  const { data } = engineBook(book).resources!.find(({ name }) => name === "SHEET_DRAWING_PLUGIN")!;
  expect(JSON.parse(data).s1.data.p.sheetTransform.to).toMatchObject({ row: 1, rowOffset: 6, column: 3, columnOffset: 20 });
});

test("끈 인쇄 모양과 빈 메모는 남기지 않고, 색으로 거른 것은 필터 단추만 남긴다", () => {
  const saved = engineBook(bookOfTables([{ name: "표", rows: [["가"]] }], "시트1"));
  saved.sheets.s1.custom = { print: { landscape: false, fit: true } };
  saved.resources = [
    { name: "SHEET_NOTE_PLUGIN", data: JSON.stringify({ s1: { 0: { 0: { row: 0, col: 0, note: " " } } } }) },
    { name: "SHEET_FILTER_PLUGIN", data: JSON.stringify({ s1: { ref: at(0, 0), filterColumns: [{ colId: 0, colorFilters: {} }], cachedFilteredOut: [1] } }) },
  ];
  const { print, notes, filter } = bookOfEngine(saved).sheets.s1;
  expect(print).toEqual({ fit: true });
  expect(notes).toBeUndefined();
  expect(filter).toEqual({ ref: at(0, 0) });
});
