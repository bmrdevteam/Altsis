import { createKeyedQueue } from "./keyedQueue";

const later = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("같은 열쇠는 차례대로, 다른 열쇠는 기다리지 않고 한다", async () => {
  const queue = createKeyedQueue();
  const log: string[] = [];
  const job = (name: string, ms: number) => async () => {
    log.push(`${name} 시작`);
    await later(ms);
    log.push(`${name} 끝`);
  };
  await Promise.all([queue("a", job("a1", 20)), queue("a", job("a2", 0)), queue("b", job("b1", 0))]);
  expect(log.indexOf("a2 시작")).toBeGreaterThan(log.indexOf("a1 끝"));
  expect(log.indexOf("b1 끝")).toBeLessThan(log.indexOf("a1 끝"));
});

test("앞의 일이 실패해도 다음 일을 하고, 실패는 부른 곳이 받는다", async () => {
  const queue = createKeyedQueue();
  const failed = queue("a", () => Promise.reject(new Error("실패")));
  const next = queue("a", async () => "됨");
  await expect(failed).rejects.toThrow("실패");
  await expect(next).resolves.toBe("됨");
});
