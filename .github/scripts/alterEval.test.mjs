import assert from "node:assert/strict";
import test from "node:test";
import { FULL_RUN_ALT, altFromLog, countToday, estimateAlt, exportOnlyLog, kstDayStartIso, measureRan, parseCommand, spentToday } from "./alterEvalRequest.mjs";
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

test("daily budget counts Alt actually spent, so a few re-measured problems cost little", () => {
  const log = "2026-12-18T00:34:30Z 5/12 · 통과 5 · 9.10 Alt\n2026-12-18T00:34:41Z 11/12 · 통과 10 · 24.92 Alt\n";
  assert.equal(altFromLog(log), 24.92);
  assert.equal(altFromLog("로그인 실패"), 0);
  assert.equal(exportOnlyLog("회차 6b2527122fc974c1f62d6d57 답만 다시 내보냅니다."), true);
  assert.equal(exportOnlyLog("61/61 · 통과 59 · 111.53 Alt"), false);
  assert.equal(estimateAlt({ only: "a,b,c" }), 9);
  assert.equal(estimateAlt({ failedOnly: true }), 40);
  assert.equal(estimateAlt({}), FULL_RUN_ALT);
  const since = "2026-12-17T15:00:00.000Z";
  const runs = [
    { id: 1, created_at: "2026-12-17T16:00:00Z", conclusion: "success" },
    { id: 2, created_at: "2026-12-17T16:10:00Z", conclusion: "success" },
    { id: 3, created_at: "2026-12-17T16:20:00Z", conclusion: "skipped" },
    { id: 9, created_at: "2026-12-17T17:00:00Z", conclusion: null },
  ];
  const known = { 1: 137.74 };
  assert.equal(spentToday(runs, { since, currentId: 9, altOf: (r) => known[r.id] ?? null }), 137.74 + FULL_RUN_ALT);
});

test("summary has numbers and failure reasons, never answers", () => {
  const text = formatSummary({ id: "r1", set: "baseline", status: "done", total: 61, passed: 59, reused: 0, runAlt: 150.2, alt: 150.2, cachedShare: 41, models: ["m"], failures: [{ id: "x", alt: 3.2, reasons: ["빠진 말: 좋아요"], calls: ["a", "b:NOT_FOUND"] }] });
  assert.match(text, /통과 \*\*59\/61\*\*/);
  assert.match(text, /캐시 읽은 입력 41%/);
  assert.match(text, /`x` \(3.2 Alt\) 빠진 말: 좋아요 · 부른 도구: a → b:NOT_FOUND/);
  const staged = formatSummary({ id: "r2", set: "s", status: "done", total: 1, passed: 1, runAlt: 1, alt: 1, cachedShare: 0, stages: [{ stage: "loop", calls: 3, in: 39000, out: 900, cached: 20000, avgChars: { sys: 7000, tools: 12000, msgs: 4000 } }, { stage: "review", calls: 1, in: 3000, out: 100, cached: 0 }] });
  assert.match(staged, /모두 4번/);
  assert.match(staged, /\| loop \| 3 \| 39000 \| 20000 \| 900 \| 7000·12000·4000 \|/);
  const priced = formatSummary({ id: "r4", set: "s", status: "done", total: 2, passed: 1, runAlt: 3, alt: 3, cachedShare: 0, costs: [{ id: "a", alt: 1.2, pass: true }, { id: "b", alt: 1.8, pass: false }] });
  assert.match(priced, /`a` 1\.2 · `b` 1\.8✗/);
  assert.doesNotMatch(priced, /통과했지만 비싼/);
  const traced = formatSummary({ id: "r5", set: "s", status: "done", total: 3, passed: 2, runAlt: 6, alt: 6, cachedShare: 0, costs: [{ id: "a", alt: 1.2, pass: true, calls: 2, tools: ["get_my_day"] }, { id: "c", alt: 3.4, pass: true, calls: 4, tools: ["find_my_form", "read_activity"] }, { id: "b", alt: 1.8, pass: false, calls: 2, tools: ["x"] }] });
  assert.match(traced, /통과했지만 비싼 문제 2개/);
  assert.match(traced, /- `c` 3\.4 Alt · 호출 4번 · find_my_form → read_activity\n- `a` 1\.2 Alt · 호출 2번 · get_my_day/);
  const probed = formatSummary({ id: "r6", set: "s", status: "done", total: 1, passed: 0, runAlt: 1, alt: 1, cachedShare: 0, probes: [{ id: "rg-webapp-follow-a", pass: false, turns: ["앱 없음 · 초안 web 1판(loop)", "앱 1판(800자) · 초안 general 1판(post)"] }] });
  assert.match(probed, /턴 살핌/);
  assert.match(probed, /`rg-webapp-follow-a`✗ 2턴: 앱 1판/);
  const loaded = formatSummary({ id: "r3", set: "s", status: "done", total: 1, passed: 1, runAlt: 1, alt: 1, cachedShare: 0, toolLoad: [{ name: "manage_schedule", loaded: 12, idle: 12, called: 0 }] });
  assert.match(loaded, /`manage_schedule` 12\/12\(부른 턴 0\)/);
  assert.match(staged, /\| review \| 1 \| 3000 \| 0 \| 100 \| - \|/);
});

test("요청 파일의 모델·추론 강도", () => {
  assert.deepEqual(parseCommand("/alter-eval model=gpt-6-luna effort=high"), { set: "baseline", only: "", failedOnly: false, errors: [], model: "gpt-6-luna", effort: "high" });
  assert.deepEqual(parseCommand("/alter-eval effort=ultra model=a;b").errors, ["effort=ultra", "model=a;b"]);
  assert.equal(parseCommand("/alter-eval tools=native").tools, "native");
  assert.deepEqual(parseCommand("/alter-eval tools=both").errors, ["tools=both"]);
  assert.equal(parseCommand("/alter-eval tier=upper").tier, "upper");
  assert.equal(parseCommand("/alter-eval model=gpt-6-luna tier=upper upper=gpt-6-x").upper, "gpt-6-x");
  assert.equal(parseCommand("/alter-eval export=6b2527122fc974c1f62d6d57").exportRun, "6b2527122fc974c1f62d6d57");
  assert.deepEqual(parseCommand("/alter-eval export=../x").errors, ["export=../x"]);
  assert.equal(estimateAlt({ exportRun: "6b2527122fc974c1f62d6d57" }), 0);
});

test("답 잠그기는 개인 키로만 연다", async () => {
  const crypto = await import("node:crypto");
  const { sealForKey, openUnderKey } = await import("./alterEvalSeal.mjs");
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const pem = publicKey.export({ type: "spki", format: "pem" });
  const sealed = sealForKey(pem, "답 원문");
  assert.ok(!JSON.stringify(sealed).includes("답 원문"));
  assert.equal(openUnderKey(privateKey.export({ type: "pkcs8", format: "pem" }), sealed), "답 원문");
});
