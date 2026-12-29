/**
 * AI 사용 기록에 남기는 기능 값마다 대시보드 「기능별」 화면 말이 있어야 한다(#2572: skill_review가 영어로 나옴).
 */
import fs from "fs";
import path from "path";
import { aiFeatureLabel } from "../../src/services/schoolDashboard.js";

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : walk(p);
    return p.endsWith(".js") && !p.endsWith(".test.js") ? [p] : [];
  });

test("기록에 쓰는 기능 값은 모두 화면 말이 있다", () => {
  const features = new Set();
  for (const file of walk(path.resolve("src"))) {
    for (const m of fs.readFileSync(file, "utf8").matchAll(/\bfeature: "([a-z][a-z_-]*)"/g)) features.add(m[1]);
  }
  expect(features.size).toBeGreaterThan(5);
  const missing = [...features].filter((f) => aiFeatureLabel(f) === f);
  expect(missing).toEqual([]);
});
