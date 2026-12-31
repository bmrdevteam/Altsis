import type { CellData, TableBlockData } from "../types";
import { coveredCells, drawnRows, insertColumnAt, insertRowAt, removeColumnAt, removeRowAt, setSpanAt } from "./tableGrid";

const cell = (id: string, more: Partial<CellData> = {}): CellData => ({ id, type: "paragraph", ...more });
/** "가>2v3"은 가로 2칸, 세로 3칸을 합친 칸 */
const grid = (...rows: string[]): TableBlockData => {
  const table = rows.map((row) =>
    row.split(" ").map((word) => {
      const [, id, col, rowSpan] = /^([^>v]+)(?:>(\d))?(?:v(\d))?$/.exec(word) as RegExpExecArray;
      return cell(id, { ...(col && { colSpan: Number(col) }), ...(rowSpan && { rowSpan: Number(rowSpan) }) });
    }),
  );
  return { columns: table[0].map(() => 1), table };
};
/** 화면에 보이는 칸만. 합친 수도 함께 적는다. */
const seen = ({ table }: TableBlockData) => {
  const covered = coveredCells(table);
  return table.map((row, r) =>
    row
      .filter((_cell, c) => !covered[r][c])
      .map(({ id, colSpan, rowSpan }) => `${id}${(colSpan ?? 1) > 1 ? `>${colSpan}` : ""}${(rowSpan ?? 1) > 1 ? `v${rowSpan}` : ""}`)
      .join(" "),
  );
};
const fresh = () => cell("새");

test("합친 칸 사이에 줄이나 열을 넣으면 합친 칸이 함께 늘어난다", () => {
  const rows = grid("가v2 나", "x 다");
  insertRowAt(rows, 1, fresh);
  expect(seen(rows)).toEqual(["가v3 나", "새", "다"]);

  const columns = grid("가>2 x 나", "다 라 마");
  insertColumnAt(columns, 1, fresh);
  expect(seen(columns)).toEqual(["가>3 나", "다 새 라 마"]);
  expect(columns.columns).toEqual([1, 1, 1, 1]);
});

test("합친 칸 바깥에 넣으면 합친 칸은 그대로다", () => {
  const data = grid("가v2 나", "x 다");
  insertRowAt(data, 0, fresh);
  insertRowAt(data, 3, fresh);
  expect(seen(data)).toEqual(["새 새", "가v2 나", "다", "새 새"]);
});

test("합친 칸에 걸친 줄이나 열을 빼면 줄어들고, 첫 줄을 빼도 글은 남는다", () => {
  const middle = grid("가v3 나", "x 다", "y 라");
  removeRowAt(middle, 1);
  expect(seen(middle)).toEqual(["가v2 나", "라"]);

  const first = grid("가v3 나", "x 다", "y 라");
  removeRowAt(first, 0);
  expect(seen(first)).toEqual(["가v2 다", "라"]);

  const column = grid("가>2 x 나", "다 라 마");
  removeColumnAt(column, 0);
  expect(seen(column)).toEqual(["가 나", "라 마"]);
});

test("합친 수는 왼쪽 위 칸에만 두어, 나누면 표가 원래대로 돌아온다", () => {
  const data = grid("가 나 다", "라 마 바");
  setSpanAt(data, { row: 0, col: 0 }, { colSpan: 2 });
  setSpanAt(data, { row: 0, col: 0 }, { rowSpan: 2 });
  expect(seen(data)).toEqual(["가>2v2 다", "바"]);
  setSpanAt(data, { row: 0, col: 0 }, { colSpan: 1, rowSpan: 1 });
  expect(seen(data)).toEqual(["가 나 다", "라 마 바"]);
});

test("예전에 여러 칸에 함께 적힌 합친 수도, 왼쪽 위 칸을 다시 나누면 지워진다", () => {
  const data = grid("가>2 나>2 다", "라 마 바");
  setSpanAt(data, { row: 0, col: 0 }, { colSpan: 1 });
  expect(seen(data)).toEqual(["가 나 다", "라 마 바"]);
});

describe("문서에 그릴 줄", () => {
  const drawn = (data: TableBlockData, count: number) =>
    drawnRows(data.table, 1, Array.from({ length: count }, (_x, i) => i)).map(({ cells, covered, rowSpans, item }) =>
      cells
        .map(({ id }, c) => (covered[c] ? "" : `${id}${item ?? ""}${rowSpans[c] ? `v${rowSpans[c]}` : ""}`))
        .filter(Boolean)
        .join(" "),
    );

  test("자료가 많아도 반복 줄 아래의 줄이 나온다", () => {
    expect(drawn(grid("교과 점수", "국 점", "합계 끝"), 4)).toEqual(["교과 점수", "국0 점0", "국1 점1", "국2 점2", "국3 점3", "합계 끝"]);
  });

  test("반복 줄 아래까지 합친 칸은 늘어난 줄만큼 늘어난다", () => {
    const data = grid("1학기v3 과목", "x 국", "y 합계");
    expect(drawn(data, 3)).toEqual(["1학기v5 과목", "국0", "국1", "국2", "합계"]);
    expect(drawn(data, 0)).toEqual(["1학기v2 과목", "합계"]);
  });

  test("자료가 없으면 반복 줄까지 합친 칸이 아래 줄을 덮지 않는다", () => {
    expect(drawn(grid("1학기v2 과목", "x 국", "합계 끝"), 0)).toEqual(["1학기v1 과목", "합계 끝"]);
  });
});
