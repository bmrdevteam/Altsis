import { renderHook } from "@testing-library/react";
import { TAltSheetRow } from "types/altSheet";
import { useStableRows } from "./useStableRows";

const row = (id: string, v: number) => ({ _id: id, data: { v } } as unknown as TAltSheetRow);
const ids = (rows: TAltSheetRow[]) => rows.map((r) => `${r._id}${r.data.v}`).join(" ");

test("정렬 칸을 고쳐도 자리를 지키고, 정렬을 바꾸거나 행이 늘면 새로 정한다", () => {
  const first = [row("a", 1), row("b", 2)];
  const { result, rerender } = renderHook(
    ({ rows, all, key }: { rows: TAltSheetRow[]; all: TAltSheetRow[]; key: string }) => useStableRows(rows, all, key, true),
    { initialProps: { rows: first, all: first, key: "asc" } }
  );
  const edited = [row("a", 9), row("b", 2)];
  rerender({ rows: [edited[1], edited[0]], all: edited, key: "asc" });
  expect(ids(result.current)).toBe("a9 b2");
  rerender({ rows: [edited[1]], all: edited, key: "asc" });
  expect(ids(result.current)).toBe("a9 b2");
  rerender({ rows: [edited[0], edited[1]], all: edited, key: "desc" });
  expect(ids(result.current)).toBe("a9 b2");
  const more = [...edited, row("c", 5)];
  rerender({ rows: [more[1], more[2], more[0]], all: more, key: "desc" });
  expect(ids(result.current)).toBe("b2 c5 a9");
});
