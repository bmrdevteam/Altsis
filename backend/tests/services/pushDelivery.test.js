import { pushFailureKind, retryDelayMs, retryPush, RETRY_DELAYS_MS, withSentAt } from "../../src/services/pushDelivery.js";

const http = (statusCode, headers = {}) => Object.assign(new Error("push"), { statusCode, headers });
const failed = (code) => Object.assign(new Error(code), { code });
const offline = failed("EAI_AGAIN");

describe("푸시 다시 보내기", () => {
  test("실패를 끝난 구독·다시 보낼 것·버릴 것으로 나눈다", () => {
    expect([404, 410].map((s) => pushFailureKind(http(s)))).toEqual(["gone", "gone"]);
    expect([429, 500, 503].map((s) => pushFailureKind(http(s)))).toEqual(["retry", "retry", "retry"]);
    expect([400, 403, 413].map((s) => pushFailureKind(http(s)))).toEqual(["drop", "drop", "drop"]);
    expect(pushFailureKind(offline)).toBe("retry");
  });

  test("받았는지 알 수 없는 실패는 다시 보내지 않는다(두 번 울리지 않게)", () => {
    expect(pushFailureKind(failed("ECONNRESET"))).toBe("drop");
    expect(pushFailureKind(new Error("Socket timeout"))).toBe("drop");
    expect(pushFailureKind(http(504))).toBe("drop");
  });

  test("알림 서버가 쉬라는 시간을 따르되 1분을 넘기지 않는다", () => {
    expect(retryDelayMs(offline, 0)).toBe(RETRY_DELAYS_MS[0]);
    expect(retryDelayMs(http(429, { "retry-after": "20" }), 0)).toBe(20000);
    expect(retryDelayMs(http(429, { "retry-after": "3600" }), 0)).toBe(60000);
  });

  test("다시 보내 성공하면 멈춘다", async () => {
    const answers = [http(503), null];
    const waits = [];
    const result = await retryPush(
      async () => {
        const err = answers.shift();
        if (err) throw err;
      },
      offline,
      async (ms) => waits.push(ms)
    );
    expect(result).toEqual({ ok: true, retries: 2 });
    expect(waits).toEqual(RETRY_DELAYS_MS.slice(0, 2));
  });

  test("정한 횟수까지만 보내고, 구독이 끝났다고 하면 바로 멈춘다", async () => {
    let calls = 0;
    const busy = await retryPush(async () => { calls += 1; throw http(503); }, http(503), async () => {});
    expect([busy.ok, calls]).toEqual([false, RETRY_DELAYS_MS.length]);
    const gone = await retryPush(async () => { throw http(410); }, http(503), async () => {});
    expect([gone.ok, gone.retries, gone.error.statusCode]).toEqual([false, 1, 410]);
  });

  test("보낸 시각을 담고 나머지는 그대로 둔다", () => {
    expect(JSON.parse(withSentAt('{"title":"가","badgeCount":2}', 5))).toEqual({ title: "가", badgeCount: 2, sentAt: 5 });
  });
});
