/**
 * 서버가 어느 시간대에서 돌든 서울 골든과 같다. jest 안에서는 프로세스 시간대를 바꿀 수 없어
 * (process.env.TZ를 바꿔도 듣지 않는다) node를 시간대마다 따로 띄워 tests/tz/checkSeoulGolden.mjs를 돌린다.
 */
import { execFileSync } from "node:child_process";
import path from "node:path";

const script = path.join(__dirname, "..", "tz", "checkSeoulGolden.mjs");

describe("서울 골든 — 서버 프로세스 시간대와 무관", () => {
  test.each(["UTC", "Asia/Seoul", "America/New_York", "Pacific/Auckland"])("TZ=%s", (zone) => {
    const out = execFileSync(process.execPath, [script], { env: { ...process.env, TZ: zone, NODE_ENV: "test" }, encoding: "utf8" });
    expect(out).toMatch(new RegExp(`^ok \\d{4,} \\(${zone}\\)`));
  });
});
