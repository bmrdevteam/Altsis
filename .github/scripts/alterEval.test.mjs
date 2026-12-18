import assert from "node:assert/strict";
import test from "node:test";
import { countToday, kstDayStartIso, measureRan, parseCommand } from "./alterEvalRequest.mjs";
import { formatSummary } from "./alterEvalSummary.mjs";

test("request command: only known words and id-shaped values are taken", () => {
  assert.equal(parseCommand("좋아요"), null);
  assert.deepEqual(parseCommand("/alter-eval"), { set: "baseline", only: "", failedOnly: false, errors: [] });
  assert.deepEqual(parseCommand("/alter-eval set=newtools only=a-1,b_2 failed\n두 번째 줄"), { set: "newtools", only: "a-1,b_2", failedOnly: true, errors: [] });
  assert.deepEqual(parseCommand("/alter-eval set=prod only=$(rm) x").errors, ["set=prod", "only=$(rm)", "x"]);
});

test("daily cap counts today's real runs only", () => {
  const since = kstDayStartIso(Date.parse("2026-12-18T01:00:00Z"));
  assert.equal(since, "2026-12-17T15:00:00.000Z");
  const runs = [
    { id: 1, created_at: "2026-12-17T16:00:00Z", conclusion: "success" },
    { id: 2, created_at: "2026-12-17T16:10:00Z", conclusion: "skipped" },
    { id: 3, created_at: "2026-12-17T14:00:00Z", conclusion: "success" },
    { id: 4, created_at: "2026-12-17T17:00:00Z", conclusion: null },
  ];
  assert.equal(countToday(runs, { since, currentId: 4 }), 1);
  assert.equal(countToday(runs, { since, currentId: 4, measured: (r) => r.id !== 1 }), 0);
  assert.equal(measureRan([{ steps: [{ name: "요청 읽기·하루 상한", conclusion: "success" }, { name: "측정", conclusion: "skipped" }] }]), false);
  assert.equal(measureRan([{ steps: [{ name: "측정", conclusion: "failure" }] }]), true);
  assert.equal(measureRan(null), true);
});

test("summary has numbers and failure reasons, never answers", () => {
  const text = formatSummary({ id: "r1", set: "baseline", status: "done", total: 61, passed: 59, reused: 0, runAlt: 150.2, alt: 150.2, cachedShare: 41, models: ["m"], failures: [{ id: "x", alt: 3.2, reasons: ["빠진 말: 좋아요"], calls: ["a", "b:NOT_FOUND"] }] });
  assert.match(text, /통과 \*\*59\/61\*\*/);
  assert.match(text, /캐시 읽은 입력 41%/);
  assert.match(text, /`x` \(3.2 Alt\) 빠진 말: 좋아요 · 부른 도구: a → b:NOT_FOUND/);
  const staged = formatSummary({ id: "r2", set: "s", status: "done", total: 1, passed: 1, runAlt: 1, alt: 1, cachedShare: 0, stages: [{ stage: "loop", calls: 3, in: 39000, out: 900, cached: 20000, avgChars: { sys: 7000, tools: 12000, msgs: 4000 } }, { stage: "review", calls: 1, in: 3000, out: 100, cached: 0 }] });
  assert.match(staged, /모두 4번/);
  assert.match(staged, /\| loop \| 3 \| 39000 \| 20000 \| 900 \| 7000·12000·4000 \|/);
  const loaded = formatSummary({ id: "r3", set: "s", status: "done", total: 1, passed: 1, runAlt: 1, alt: 1, cachedShare: 0, toolLoad: [{ name: "manage_schedule", loaded: 12, idle: 12, called: 0 }] });
  assert.match(loaded, /`manage_schedule` 12\/12\(부른 턴 0\)/);
  assert.match(staged, /\| review \| 1 \| 3000 \| 0 \| 100 \| - \|/);
});
