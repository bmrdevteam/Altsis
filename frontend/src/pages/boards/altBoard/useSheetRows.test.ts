import { act, renderHook, waitFor } from "@testing-library/react";
import { TAltSheetRow } from "types/altSheet";
import { useSheetRows } from "./useSheetRows";

const row = (id: string, data: Record<string, unknown> = {}) =>
  ({ _id: id, form: "f1", data } as unknown as TAltSheetRow);

/** 서버 흉내: 목록은 칸 없이, ids는 본문까지 */
const makeFetch = (missingIds: string[] = []) =>
  jest.fn(async (query: { form: string; fields?: string; ids?: string }) => {
    if (query.ids !== undefined) {
      return query.ids
        .split(",")
        .filter((id) => !missingIds.includes(id))
        .map((id) => row(id, { body: `본문 ${id}` }));
    }
    return ["a", "b", "c"].map((id) => row(id));
  });

const setup = (fetchRows = makeFetch()) => {
  const onError = jest.fn();
  const hook = renderHook(() =>
    useSheetRows({ formId: "f1", enabled: true, wanted: "", fetchRows, onError })
  );
  return { ...hook, fetchRows, onError };
};

describe("useSheetRows 문서 보기 본문 받기", () => {
  test("목록은 칸 없이 받고, 요청한 행만 본문까지 받는다", async () => {
    const { result, fetchRows } = setup();
    await waitFor(() => expect(result.current.rows).toHaveLength(3));
    expect(fetchRows).toHaveBeenCalledWith({ form: "f1", fields: "" });
    expect(result.current.isFullRow("a")).toBe(false);

    await act(async () => {
      await result.current.loadFullRows(["a", "b"]);
    });
    expect(fetchRows).toHaveBeenLastCalledWith({ form: "f1", ids: "a,b" });
    expect(result.current.isFullRow("a")).toBe(true);
    expect(result.current.isFullRow("c")).toBe(false);
    expect(result.current.rows[0].data).toEqual({ body: "본문 a" });

    // 이미 받은 행은 다시 받지 않는다
    const calls = fetchRows.mock.calls.length;
    await act(async () => {
      await result.current.loadFullRows(["a"]);
    });
    expect(fetchRows.mock.calls.length).toBe(calls);
  });

  test("내보내기는 덜 받은 행만 더 받아 순서대로 돌려준다", async () => {
    const { result, fetchRows } = setup(makeFetch(["c"]));
    await waitFor(() => expect(result.current.rows).toHaveLength(3));
    await act(async () => {
      await result.current.loadFullRows(["a"]);
    });
    let out: TAltSheetRow[] | null = null;
    await act(async () => {
      out = await result.current.fullRowsFor(result.current.rows);
    });
    expect(fetchRows).toHaveBeenLastCalledWith({ form: "f1", ids: "b,c" });
    // c는 서버가 주지 않았으니(지워진 행) 빠진다
    expect((out as unknown as TAltSheetRow[]).map((r) => r._id)).toEqual(["a", "b"]);
    expect(result.current.rows.map((r) => r._id)).toEqual(["a", "b"]);
  });

  test("받지 못하면 null을 돌려주고 오류를 알린다", async () => {
    const fetchRows = jest.fn(async (query: { ids?: string }) => {
      if (query.ids) throw new Error("network");
      return [row("a")];
    });
    const { result, onError } = setup(fetchRows as never);
    await waitFor(() => expect(result.current.rows).toHaveLength(1));
    let out: unknown = "unset";
    await act(async () => {
      out = await result.current.loadFullRows(["a"]);
    });
    expect(out).toBeNull();
    expect(onError).toHaveBeenCalled();
    expect(result.current.isFullRow("a")).toBe(false);
  });
});
