import { isTransientModelError, withModelRetry } from "../modelRetry.js";

const failing = (err, times = 1) => {
  let n = 0;
  return jest.fn(async () => {
    n += 1;
    if (n <= times) throw err;
    return { text: "답" };
  });
};

describe("모델 호출 한 번 더(#1489)", () => {
  test("잠깐의 실패(503·시간 초과)는 한 번 더 불러 답을 살린다", async () => {
    const call = failing(Object.assign(new Error("overloaded"), { status: 503 }));
    await expect(withModelRetry(call, { delayMs: 0 })).resolves.toEqual({ text: "답" });
    expect(call).toHaveBeenCalledTimes(2);
    expect(isTransientModelError(Object.assign(new Error("x"), { code: "ETIMEDOUT" }))).toBe(true);
    expect(isTransientModelError(new Error("fetch failed"))).toBe(true);
  });

  test("키·모델 오류와 멈춘 요청은 다시 부르지 않고, 두 번째 실패는 그대로 던진다", async () => {
    const bad = failing(Object.assign(new Error("invalid key"), { status: 401 }));
    await expect(withModelRetry(bad, { delayMs: 0 })).rejects.toThrow("invalid key");
    expect(bad).toHaveBeenCalledTimes(1);
    expect(isTransientModelError(Object.assign(new Error("aborted"), { name: "AbortError" }))).toBe(false);
    const twice = failing(Object.assign(new Error("busy"), { status: 429 }), 2);
    await expect(withModelRetry(twice, { delayMs: 0 })).rejects.toThrow("busy");
    expect(twice).toHaveBeenCalledTimes(2);
  });
});
