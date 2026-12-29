import { createTogether } from "../togetherCalls.js";

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const setup = (done = new Set()) => {
  const log = [];
  const search = { readOnly: true, together: true, execute: async (_ctx, { q }) => { log.push(`시작 ${q}`); await wait(5); log.push(`끝 ${q}`); if (q === "실패") throw new Error("x"); return q; } };
  const byName = new Map([["web_search", search], ["read", { readOnly: true, execute: async () => log.push("read") }]]);
  return { log, together: createTogether(byName, { ctx: {}, clean: (args) => args, keyOf: JSON.stringify, done }) };
};
const call = (q) => ({ name: "web_search", arguments: { q } });

describe("함께 부른 검색은 동시에 돌린다(2026-12-26 web2 측정: 차례로 돌려 77초)", () => {
  test("이어진 검색을 한꺼번에 시작하고 결과는 호출마다 받는다", async () => {
    const { log, together } = setup();
    const calls = [call("가"), call("나"), { name: "read" }];
    together.start(calls, 0);
    expect(await Promise.all([together.take(calls[0]), together.take(calls[1])])).toEqual(["가", "나"]);
    expect(log.slice(0, 2)).toEqual(["시작 가", "시작 나"]);
    expect(together.take(calls[2])).toBeUndefined();
  });
  test("하나뿐이거나, 같은 검색이거나, 이미 읽은 것은 먼저 돌리지 않는다", async () => {
    const { log, together } = setup(new Set(['web_search:{"q":"다"}']));
    together.start([call("가"), { name: "read" }, call("나")], 0);
    const calls = [call("가"), call("가"), call("다")];
    together.start(calls, 0);
    await together.take(calls[0]);
    expect(log).toEqual(["시작 가", "끝 가"]);
    expect(together.take(calls[1])).toBeUndefined();
  });
  test("실패한 검색은 그 호출을 기다릴 때만 실패한다", async () => {
    const { together } = setup();
    const calls = [call("가"), call("실패")];
    together.start(calls, 0);
    await expect(together.take(calls[0])).resolves.toBe("가");
    await expect(together.take(calls[1])).rejects.toThrow("x");
  });
});
