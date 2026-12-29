import { styleOf, TBook, TBookStyle } from "components/sheetBook/book";
import { readXlsx } from "components/sheetBook/xlsxRead";
import { writeXlsx } from "components/sheetBook/xlsxWrite";
import { SHEETS } from "./contents/sheets";
import { wornLook } from "./docWorn";
import { LOOK_IDS, LOOKS } from "./looks";
import { drawSheet } from "./render/sheet";
import { dressBook } from "./render/sheetDress";
import { sampleContext } from "./sampleContext";

const context = sampleContext("한빛학교", "2026-12-27");
const drawn = (at: number, look: keyof typeof LOOKS) => drawSheet(SHEETS[at].make(context) as any, LOOKS[look]);
/** 화면에 보이는 것만: 빈 값과 「없음」은 같다 */
const looksOf = (book: TBook) =>
  book.sheetOrder.map((id) => {
    const sheet = book.sheets[id];
    const cells = Object.entries(sheet.cellData).flatMap(([row, line]) =>
      Object.entries(line).map(([column, cell]) => {
        const { bd, fs, bl, ff, cl, bg, ht, vt, tb, n } = (styleOf(book, cell) ?? {}) as TBookStyle;
        const lines = Object.entries(bd ?? {})
          .filter(([, side]) => side)
          .map(([side, value]) => `${side}${value!.s}${value!.cl?.rgb}`);
        return [
          `${row}:${column}`,
          cell.v ?? null,
          cell.f ?? null,
          [fs, bl || 0, ff || "맑은 고딕", cl?.rgb, bg?.rgb ?? null, ht, vt, tb, n?.pattern, ...lines.sort()].join(" "),
        ];
      }),
    );
    return {
      top: sheet.rowData[0]?.h,
      cells: cells.filter(([, value, formula, look]) => value !== null || formula || /#/.test(look as string)),
    };
  });
const reopened = async (book: TBook) => readXlsx(await writeXlsx(book));

// 브라우저에 있는 압축 풀개를 Node의 것으로 채운다(jsdom에는 없다)
beforeAll(() => {
  const { CompressionStream, DecompressionStream } = require("stream/web");
  Object.assign(globalThis, { CompressionStream, DecompressionStream });
});

test.each(SHEETS.map(({ id }, at) => [id, at] as const))(
  "%s: 어느 스타일에서 갈아입혀도 처음부터 그 스타일로 만든 시트와 같다",
  (_id, at) => {
    LOOK_IDS.forEach((from) =>
      LOOK_IDS.filter((to) => to !== from).forEach((to) =>
        expect({ from, to, book: looksOf(dressBook(drawn(at, from), LOOKS[from], LOOKS[to])) }).toEqual({
          from,
          to,
          book: looksOf(drawn(at, to)),
        }),
      ),
    );
  },
);

test("엑셀 파일로 저장했다가 다시 연 시트도 알아보고 갈아입힌다", async () => {
  for (const from of LOOK_IDS) {
    const book = await reopened(drawn(0, from));
    expect(wornLook(JSON.stringify(book))).toBe(from);
    const to = from === "apricot" ? "grid" : "apricot";
    const wanted = looksOf(await reopened(drawn(0, to)));
    expect(looksOf(await reopened(dressBook(book, LOOKS[from], LOOKS[to])))).toEqual(wanted);
  }
});

test("사용자가 칠한 칸과 쓴 값은 그대로 두고, 스타일이 없는 칸은 건드리지 않는다", () => {
  const book = drawn(0, "indigo");
  const cells = book.sheets[book.sheetOrder[0]].cellData;
  const row = Number(Object.keys(cells).find((r) => cells[Number(r)][1]?.s && Number(r) > 8));
  cells[row][2] = { ...cells[row][2], v: "고친 글", s: { ...(cells[row][2].s as TBookStyle), bg: { rgb: "#ffff00" } } };
  cells[row][15] = { v: "옆에 쓴 글", s: { bl: 1, cl: { rgb: "#123456" } } };
  const next = dressBook(book, LOOKS.indigo, LOOKS.dancheong);
  const line = next.sheets[next.sheetOrder[0]].cellData[row];
  expect(line[2].v).toBe("고친 글");
  expect((line[2].s as TBookStyle).bg?.rgb).toBe("#ffff00");
  expect((line[2].s as TBookStyle).cl?.rgb).toBe(LOOKS.dancheong.ink);
  expect(line[15]).toEqual(cells[row][15]);
});
