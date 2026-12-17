import assert from "node:assert/strict";
import test from "node:test";
import { countToday, kstDayStartIso, mayStart, parseCommand } from "./alterEvalRequest.mjs";
import { formatSummary } from "./alterEvalSummary.mjs";

test("comment command: only known words and id-shaped values are taken", () => {
  assert.equal(parseCommand("좋아요"), null);
  assert.deepEqual(parseCommand("/alter-eval"), { set: "baseline", only: "", failedOnly: false, errors: [] });
  assert.deepEqual(parseCommand("/alter-eval set=newtools only=a-1,b_2 failed\n두 번째 줄"), { set: "newtools", only: "a-1,b_2", failedOnly: true, errors: [] });
  assert.deepEqual(parseCommand("/alter-eval set=prod only=$(rm) x").errors, ["set=prod", "only=$(rm)", "x"]);
});

test("who may start: allowed logins or owners and members", () => {
  assert.equal(mayStart({ login: "devgoodway", association: "NONE" }), true);
  assert.equal(mayStart({ login: "MrGoodway123", association: "NONE" }), true);
  assert.equal(mayStart({ login: "someone", association: "MEMBER" }), true);
  assert.equal(mayStart({ login: "someone", association: "CONTRIBUTOR" }), false);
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
});

test("summary has numbers and failure reasons, never answers", () => {
  const text = formatSummary({ id: "r1", set: "baseline", status: "done", total: 61, passed: 59, reused: 0, runAlt: 150.2, alt: 150.2, cachedShare: 41, models: ["m"], failures: [{ id: "x", alt: 3.2, reasons: ["빠진 말: 좋아요"] }] });
  assert.match(text, /통과 \*\*59\/61\*\*/);
  assert.match(text, /캐시 읽은 입력 41%/);
  assert.match(text, /`x` \(3.2 Alt\) 빠진 말: 좋아요/);
});
