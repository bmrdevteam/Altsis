import { createNonOverlappingRunner } from "../../src/services/nonOverlapping.js";

const flush = () => new Promise((resolve) => setImmediate(resolve));

const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe("createNonOverlappingRunner", () => {
  it("기다리지 않고 돌아오며, 앞선 실행이 끝나기 전에는 다시 시작하지 않는다", async () => {
    const gate = deferred();
    let started = 0;
    const kick = createNonOverlappingRunner(() => {
      started += 1;
      return gate.promise;
    });

    expect(kick()).toBe(true);
    await flush();
    expect(started).toBe(1);

    expect(kick()).toBe(false);
    await flush();
    expect(started).toBe(1);

    gate.resolve();
    await flush();
    expect(kick()).toBe(true);
    await flush();
    expect(started).toBe(2);
  });

  it("실패는 onError 로 넘기고 다음 실행을 막지 않는다", async () => {
    const errors = [];
    let calls = 0;
    const kick = createNonOverlappingRunner(
      () => {
        calls += 1;
        if (calls === 1) return Promise.reject(new Error("모델 호출 실패"));
        return undefined;
      },
      (err) => errors.push(err.message)
    );

    expect(kick()).toBe(true);
    await flush();
    expect(errors).toEqual(["모델 호출 실패"]);

    expect(kick()).toBe(true);
    await flush();
    expect(calls).toBe(2);
  });

  it("작업이 바로 예외를 던져도 호출한 쪽으로 새지 않는다", async () => {
    const errors = [];
    const kick = createNonOverlappingRunner(
      () => {
        throw new Error("바로 실패");
      },
      (err) => errors.push(err.message)
    );

    expect(() => kick()).not.toThrow();
    await flush();
    expect(errors).toEqual(["바로 실패"]);
    expect(kick()).toBe(true);
  });
});
