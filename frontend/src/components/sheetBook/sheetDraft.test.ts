import { LOOKS } from "components/samples/looks";
import { cellValue, TBookCell, TBookRange, TBookStyle } from "./book";
import { opPlace, runSheetOps, TSheetDesk, TSheetOp } from "./sheetDraft";

/** 칸을 기억만 하는 책상. 수식은 셈하지 않는다. */
const deskWith = (start: (string | number)[][] = [], merged: TBookRange[] = []) => {
  const cells = new Map<string, TBookCell>();
  const widths = new Map<number, number>();
  const heights = new Map<number, number>();
  const calls: string[] = [];
  const key = (row: number, column: number) => `${row}:${column}`;
  const get = (row: number, column: number) => cells.get(key(row, column)) ?? null;
  const desk: TSheetDesk = {
    open: (name) => void calls.push(`open ${name}`),
    rename: (name) => void calls.push(`rename ${name}`),
    setRowHeight: (row, height) => void heights.set(row, height),
    hideGridlines: () => void calls.push("hideGridlines"),
    read: ({ startRow, startColumn, endRow, endColumn }) =>
      Array.from({ length: endRow - startRow + 1 }, (_, r) =>
        Array.from({ length: endColumn - startColumn + 1 }, (_unused, c) => {
          const cell = get(startRow + r, startColumn + c);
          return { cell, formula: cell?.f ?? "" };
        })
      ),
    computed: async () => undefined,
    styleAt: (row, column) => (get(row, column)?.s as TBookStyle) ?? null,
    write: (list) => list.forEach(({ row, column, cell }) => cells.set(key(row, column), { ...get(row, column), ...cell })),
    merges: () => merged,
    merge: (range) => void merged.push(range),
    columnWidth: (column) => widths.get(column) ?? 88,
    setColumnWidth: (column, width) => void widths.set(column, width),
    freeze: (rows, columns) => void calls.push(`freeze ${rows} ${columns}`),
    insertRows: (at, count) => void calls.push(`insertRows ${at} ${count}`),
    deleteRows: (at, count) => void calls.push(`deleteRows ${at} ${count}`),
    insertColumns: (at, count) => void calls.push(`insertColumns ${at} ${count}`),
    deleteColumns: (at, count) => void calls.push(`deleteColumns ${at} ${count}`),
  };
  start.forEach((line, row) =>
    line.forEach((value, column) => cells.set(key(row, column), typeof value === "string" && value.startsWith("=") ? { f: value, v: 0 } : { v: value }))
  );
  const texts = (rows: number, columns: number) =>
    Array.from({ length: rows }, (_, r) => Array.from({ length: columns }, (_unused, c) => get(r, c)?.f || (cellValue(get(r, c)) ?? "")));
  return { desk, get, texts, widths, heights, calls, run: (...ops: TSheetOp[]) => runSheetOps(desk, ops) };
};

test("표를 놓으면 머리 줄과 합계 줄을 꾸미고, 수처럼 적은 글은 수로 둔다", async () => {
  const { run, get, texts, widths } = deskWith();
  const done = await run({
    op: "set", at: "A1", look: "table", total: true,
    rows: [["항목", "수량"], ["아주 긴 이름의 학급 준비물 목록", "1,200"], ["010-1234-5678", 30], ["합계", "=SUM(B2:B3)"]],
  });
  expect(done).toEqual({ count: 8, changed: 0, kept: 0 });
  expect(texts(4, 2)).toEqual([["항목", "수량"], ["아주 긴 이름의 학급 준비물 목록", 1200], ["010-1234-5678", 30], ["합계", "=SUM(B2:B3)"]]);
  expect((get(0, 0)?.s as TBookStyle).bl).toBe(1);
  expect((get(1, 0)?.s as TBookStyle).bl).toBeUndefined();
  expect((get(3, 1)?.s as TBookStyle).bl).toBe(1);
  expect(widths.get(0)).toBeGreaterThan(200);
});

test("채운 수식은 칸마다 따라 바뀌고, 묶은 자리는 그대로다. 있던 값을 바꾼 칸을 센다", async () => {
  const { run, texts } = deskWith([["값", "비율"], [10, "옛값"], [30, ""]]);
  const done = await run({ op: "fill", range: "B2:B3", formula: "=A2/SUM(A$2:A$3)" });
  expect(done).toMatchObject({ count: 2, changed: 1 });
  expect(texts(3, 2)[2][1]).toBe("=A3/SUM(A$2:A$3)");
});

test("새 칸은 옆 칸의 모양을 따른다", async () => {
  const { desk, run, get } = deskWith([["항목"], ["공책"]]);
  desk.write([{ row: 1, column: 0, cell: { s: { bl: 1 } } }]);
  await run({ op: "set", at: "B2", rows: [[3]] });
  expect(get(1, 1)?.s).toEqual({ bl: 1 });
});

test("정렬은 수, 글, 빈 칸의 차례이고 같은 줄의 수식이 따라간다", async () => {
  const { run, texts } = deskWith([["가", 2, "=B1*2"], ["나", "", "=B2*2"], ["다", 10, "=B3*2"], ["라", "없음", "=B4*2"]]);
  await run({ op: "sort", range: "A1:C4", by: [{ column: "B", desc: true }] });
  expect(texts(4, 3)).toEqual([["라", "없음", "=B1*2"], ["다", 10, "=B2*2"], ["가", 2, "=B3*2"], ["나", "", "=B4*2"]]);
});

test("겹친 줄과 빈 줄을 빼고 위로 당긴다", async () => {
  const { run, texts } = deskWith([["김", 1], ["이", 2], ["", ""], ["김", 3]]);
  await run({ op: "dedupe", range: "A1:B4", by: ["A"] });
  expect(texts(4, 2)).toEqual([["김", 1], ["이", 2], ["", ""], ["", ""]]);
});

test("합친 칸이 걸리면 정렬하지 않고 센다. 줄과 칸의 번호는 0부터 넘긴다", async () => {
  const { run, calls, texts } = deskWith([[2], [1]], [{ startRow: 0, startColumn: 0, endRow: 0, endColumn: 1 }]);
  const done = await run(
    { op: "sort", range: "A1:A2", by: [{ column: "A" }] },
    { op: "sheet", name: "2학기" },
    { op: "insertRows", at: 6, count: 2 },
    { op: "deleteColumns", at: "C", count: 1 },
    { op: "freeze", rows: 1, columns: 0 }
  );
  expect(done.kept).toBe(1);
  expect(texts(2, 1)).toEqual([[2], [1]]);
  expect(calls).toEqual(["open 2학기", "insertRows 5 2", "deleteColumns 2 1", "freeze 1 0"]);
});

test("명령의 자리를 읽는다", () => {
  expect(opPlace({ op: "set", at: "B2", rows: [[1, 2], [3, 4]] })).toBe("B2:C3");
  expect(opPlace({ op: "set", at: "B2", rows: [[1]] })).toBe("B2");
  expect(opPlace({ op: "insertRows", at: 6, count: 1 })).toBe("6");
});

const PAGE = {
  name: "장부", title: "동아리 장부", sub: "쓴 날 바로 적습니다",
  columns: [{ label: "날짜", kind: "center" as const }, { label: "내용" }, { label: "금액", kind: "money" as const }],
  rows: [["2026-12-01", "겨울 캠프에서 쓸 준비물과 간식을 한꺼번에 사고 남은 돈을 돌려받음", 50000], [null, null, null]],
  total: ["합계", null, "=SUM(D$6:D$7)"],
};

test("견본 스타일의 쪽을 표의 자리에 그리고, 긴 글의 줄은 높인다", async () => {
  const { desk, get, calls, heights, widths } = deskWith();
  const done = await runSheetOps(desk, [{ op: "rename", name: "장부" }, { op: "page", page: PAGE }], LOOKS.ink);
  expect(done).toMatchObject({ count: 10, changed: 0, kept: 0 });
  expect(calls).toEqual(["rename 장부", "hideGridlines"]);
  expect([get(4, 1)?.v, get(5, 3)?.v, get(7, 3)?.f]).toEqual(["날짜", 50000, "=SUM(D$6:D$7)"]);
  expect((get(5, 3)?.s as TBookStyle).n?.pattern).toBe("#,##0");
  expect(heights.get(5)).toBeGreaterThan(heights.get(6)!);
  expect(widths.get(2)).toBeLessThanOrEqual(400);
});

test("합계 줄 아래 둘째 줄(반 평균)도 같은 모양으로 그린다", async () => {
  const { desk, get } = deskWith();
  await runSheetOps(desk, [{ op: "page", page: { ...PAGE, total2: ["반 평균", null, "=AVERAGE(D$6:D$7)"] } }], LOOKS.ink);
  expect([get(7, 1)?.v, get(8, 1)?.v, get(8, 3)?.f]).toEqual(["합계", "반 평균", "=AVERAGE(D$6:D$7)"]);
  expect(get(8, 3)?.s).toEqual(get(7, 3)?.s);
});

test("스타일을 입은 시트의 새 표는 그 스타일의 머리 줄을 쓴다", async () => {
  const { desk, get } = deskWith();
  await runSheetOps(desk, [{ op: "set", at: "B2", look: "table", rows: [["항목"], ["공책"]] }], LOOKS.indigo);
  expect((get(1, 1)?.s as TBookStyle).bg?.rgb).toBe(LOOKS.indigo.deep);
});
