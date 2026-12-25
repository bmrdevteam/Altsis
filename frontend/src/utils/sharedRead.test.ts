import { createSharedRead } from "./sharedRead";

const later = <T,>() => {
  let done!: (value: T) => void;
  let fail!: (err: Error) => void;
  const promise = new Promise<T>((resolve, reject) => ((done = resolve), (fail = reject)));
  return { promise, done, fail };
};

describe("나눠 쓰는 읽기", () => {
  test("진행 중인 요청과 방금 읽은 값을 함께 쓴다", async () => {
    const cache = createSharedRead<number>();
    const fetcher = jest.fn(async () => 1);
    await Promise.all([cache.read("k", fetcher), cache.read("k", fetcher)]);
    await cache.read("k", fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  test("무효로 만든 뒤 늦게 온 옛 값은 담지 않는다(#2751)", async () => {
    const cache = createSharedRead<number>();
    const before = later<number>();
    const after = later<number>();
    const old = cache.read("k", () => before.promise);
    cache.invalidate();
    const fresh = cache.read("k", () => after.promise);
    after.done(1);
    await fresh;
    before.done(0);
    await old;
    expect(await cache.read("k", async () => 9)).toBe(1);
  });

  test("옛 요청이 먼저 끝나거나 실패해도 새 요청은 계속 함께 쓴다", async () => {
    const cache = createSharedRead<number>();
    const before = later<number>();
    const after = later<number>();
    const old = cache.read("k", () => before.promise);
    cache.invalidate("k");
    const fresh = cache.read("k", () => after.promise);
    before.fail(new Error("x"));
    await expect(old).rejects.toThrow("x");
    const extra = jest.fn(async () => 9);
    const shared = cache.read("k", extra);
    after.done(1);
    expect(await Promise.all([fresh, shared])).toEqual([1, 1]);
    expect(extra).not.toHaveBeenCalled();
  });

  test("실패는 담지 않아 다음에 다시 읽는다", async () => {
    const cache = createSharedRead<number>();
    await expect(cache.read("k", async () => { throw new Error("x"); })).rejects.toThrow("x");
    expect(await cache.read("k", async () => 2)).toBe(2);
  });
});
