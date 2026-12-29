import { bookOfTables, TBook } from "./book";
import { bytesOfUrl, dataUrl } from "./dataUrl";
import { lostInXlsx } from "./xlsxLost";
import { readXlsx } from "./xlsxRead";
import { readValidations } from "./xlsxValidations";
import { writeXlsx } from "./xlsxWrite";
import { child, parseXml } from "./xml";

beforeAll(() => {
  const { CompressionStream, DecompressionStream } = require("stream/web");
  Object.assign(globalThis, { CompressionStream, DecompressionStream });
});

const PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const at = (startRow: number, startColumn: number, endRow = startRow, endColumn = startColumn) => ({ startRow, startColumn, endRow, endColumn });

const made = (): TBook => {
  const book = bookOfTables(
    [
      { name: "신청", rows: [["이름", "종목", "안내"], ["가온", "", "누리집"], ["나래", "", "종목 보기"]] },
      { name: "종목 '표'", rows: [["축구"], ["배구"]] },
    ],
    "시트1",
  );
  const [first] = [book.sheets.s1];
  first.cellData[1][2].custom = { link: { url: "https://a.kr/?a=1&b=2" } };
  first.cellData[2][2].custom = { link: { sheet: "s2", cell: "A2" } };
  first.validations = [
    { uid: "v1", ranges: [at(1, 1, 9)], type: "list", formula1: "축구,배구", allowBlank: true, errorStyle: 1, showErrorMessage: true },
    { uid: "v2", ranges: [at(1, 3, 9)], type: "list", formula1: "='종목 ''표'''!$A$1:$A$2", allowBlank: true, errorStyle: 1, showErrorMessage: true },
    { uid: "v3", ranges: [at(1, 4), at(3, 4)], type: "whole", operator: "between", formula1: "1", formula2: "6", allowBlank: true, errorStyle: 1, showErrorMessage: true, error: "1~6" },
    { uid: "v4", ranges: [at(1, 5)], type: "date", operator: "greaterThanOrEqual", formula1: "46000", allowBlank: true, errorStyle: 2, showErrorMessage: true },
  ];
  first.notes = [{ row: 0, column: 1, text: "하나만 <골라요>\n둘은 안 됨" }, { row: 2, column: 0, text: "전학" }];
  first.pictures = [
    { id: "p1", src: PIXEL, row: 4, column: 1, x: 10, y: 4, width: 200, height: 100 },
    { id: "p2", src: PIXEL, row: 9, column: 0, x: 0, y: 0, width: 40, height: 40, angle: 90 },
  ];
  first.print = { landscape: true, fit: true, lines: false, head: 2 };
  return book;
};

test("링크·입력 제한·메모·그림·인쇄 모양이 파일을 거쳐도 그대로고, 사라진다고 하지 않는다", async () => {
  const book = made();
  const bytes = await writeXlsx(book);
  expect(await lostInXlsx(bytes)).toEqual([]);
  const [first, second] = [(await readXlsx(bytes)).sheets.s1, book.sheets.s1];
  expect(first.cellData[1][2].custom).toEqual(second.cellData[1][2].custom);
  expect(first.cellData[2][2].custom).toEqual(second.cellData[2][2].custom);
  expect(first.validations).toEqual(second.validations);
  expect(first.notes).toEqual(second.notes);
  expect(first.pictures).toEqual(second.pictures);
  expect(first.print).toEqual(second.print);
});

test("빈 칸에 남은 링크와 지운 시트로 가는 링크는 적지 않는다", async () => {
  const book = made();
  Object.assign(book.sheets.s1.cellData[1][2], { v: null });
  Object.assign(book.sheets.s1.cellData[2][2], { custom: { link: { sheet: "없음" } } });
  const cells = (await readXlsx(await writeXlsx(book))).sheets.s1.cellData;
  expect(Object.values(cells).flatMap((line) => Object.values(line)).some(({ custom }) => custom)).toBe(false);
});

test("다른 시트의 칸을 고르는 목록은 엑셀이 뒤에 더한 자리에서도 읽고, 이름을 쓰는 것은 옮기지 못했다고 센다", () => {
  const xml = `<worksheet><dataValidations><dataValidation type="list" sqref="A1"><formula1>단가</formula1></dataValidation><dataValidation sqref="B1"/></dataValidations>
    <extLst><ext><x14:dataValidations><x14:dataValidation type="list" allowBlank="1" showErrorMessage="1"><x14:formula1><xm:f>명단!$A$1:$A$3</xm:f></x14:formula1><xm:sqref>C1:C5</xm:sqref></x14:dataValidation></x14:dataValidations></ext></extLst></worksheet>`;
  const { validations, lost } = readValidations(child(parseXml(xml), "worksheet"), new Set(["단가"]));
  expect(lost).toBe(1);
  expect(validations).toMatchObject([{ type: "list", formula1: "=명단!$A$1:$A$3", ranges: [at(0, 2, 4)] }]);
});

test("큰 그림의 내용도 주소로 바꾸었다가 그대로 되돌린다", () => {
  const bytes = Uint8Array.from({ length: 70000 }, (_, n) => n % 251);
  expect(Array.from(bytesOfUrl(dataUrl(bytes, "image/png"))!.bytes)).toEqual(Array.from(bytes));
  expect(bytesOfUrl("https://a.kr/a.png")).toBeNull();
});

test("칸 선은 정하지 않으면 화면의 눈금선을 따르고, 엑셀에서 끈 파일은 꺼진 채로 연다", async () => {
  const again = async (book: TBook) => (await readXlsx(await writeXlsx(book))).sheets.s1.print;
  const book = bookOfTables([{ name: "표", rows: [["가"]] }], "시트1");
  expect(await again(book)).toBeUndefined();
  book.sheets.s1.print = { lines: false };
  expect(await again(book)).toEqual({ lines: false });
  Object.assign(book.sheets.s1, { showGridlines: 0, print: undefined });
  expect(await again(book)).toBeUndefined();
});
