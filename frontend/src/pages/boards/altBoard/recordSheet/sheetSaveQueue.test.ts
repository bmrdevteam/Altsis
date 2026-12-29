import type { TSheetCellChange, TSheetCellSaveResult } from "types/altSheet";
import { SAVE_CHUNK, SheetSaveQueue } from "./sheetSaveQueue";

const change = (field: string, value: string | null, base: unknown = null, row = "r1"): TSheetCellChange => ({ row, field, value, base });
const accept = (changes: TSheetCellChange[]): TSheetCellSaveResult => ({
  saved: changes.map(({ row, field, value }) => ({ row, field, value })),
  conflicts: [],
  invalid: [],
});
const make = (save: jest.Mock) => {
  const onResult = jest.fn();
  const onStatus = jest.fn();
  return { queue: new SheetSaveQueue({ save, onResult, onStatus, delay: 100, retryDelay: 1000 }), onResult, onStatus };
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test("이어서 고친 칸은 한 번에, 마지막 값과 처음 본 값으로 보낸다", async () => {
  const save = jest.fn(async (c: TSheetCellChange[]) => accept(c));
  const { queue, onStatus } = make(save);
  queue.add(change("a", "1", "처음"));
  queue.add(change("a", "2", "처음"));
  queue.add(change("b", "3"));
  expect(save).not.toHaveBeenCalled();
  await queue.flush();
  expect(save.mock.calls).toEqual([[[change("a", "2", "처음"), change("b", "3")]]]);
  expect(queue.hasPending).toBe(false);
  expect(onStatus).toHaveBeenLastCalledWith("saved");
});

test("보내는 중에 다시 고치면 앞의 저장이 끝난 뒤, 보낸 값을 바탕으로 보낸다", async () => {
  let release: (() => void) | null = null;
  const save = jest.fn(
    (c: TSheetCellChange[]) => new Promise<TSheetCellSaveResult>((ok) => { release = () => ok(accept(c)); })
  );
  const { queue } = make(save);
  queue.add(change("a", "1", "처음"));
  const done = queue.flush();
  queue.add(change("a", "2", "처음"));
  expect(save).toHaveBeenCalledTimes(1);
  release!();
  await Promise.resolve();
  await Promise.resolve();
  expect(save.mock.calls[1][0]).toEqual([change("a", "2", "1")]);
  release!();
  await done;
  expect(queue.hasPending).toBe(false);
});

test("못 보내면 들고 있다가 다시 보내고, 그사이 고친 값이 이긴다", async () => {
  const save = jest.fn(async (c: TSheetCellChange[]) => accept(c)).mockRejectedValueOnce(new Error("끊김"));
  const { queue, onStatus } = make(save as jest.Mock);
  queue.add(change("a", "1", "처음"));
  await queue.flush();
  expect(onStatus).toHaveBeenLastCalledWith("error", expect.any(Error));
  expect(queue.pendingValue("r1", "a")).toBe("1");
  queue.add(change("a", "2", "처음"));
  await queue.flush();
  expect(save.mock.calls[1][0]).toEqual([change("a", "2", "처음")]);
});

test("보내는 중에 비운 칸을 또 고치면 빈 값을 바탕으로 보낸다", async () => {
  let release: (() => void) | null = null;
  const save = jest.fn(
    (c: TSheetCellChange[]) => new Promise<TSheetCellSaveResult>((ok) => { release = () => ok(accept(c)); })
  );
  const { queue } = make(save);
  queue.add(change("a", null, "처음"));
  void queue.flush();
  queue.add(change("a", "2", "처음"));
  release!();
  await Promise.resolve();
  await Promise.resolve();
  expect(save.mock.calls[1][0]).toEqual([change("a", "2", null)]);
});

test("칸이 많으면 나눠 보낸다", async () => {
  const save = jest.fn(async (c: TSheetCellChange[]) => accept(c));
  const { queue } = make(save);
  for (let i = 0; i < SAVE_CHUNK + 3; i++) queue.add(change("a", "x", null, `r${i}`));
  await queue.flush();
  expect(save.mock.calls.map(([c]) => c.length)).toEqual([SAVE_CHUNK, 3]);
});
