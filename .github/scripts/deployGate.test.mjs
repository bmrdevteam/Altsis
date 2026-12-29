import test from "node:test";
import assert from "node:assert/strict";
import { decide, GAP_MS, MEASURE_MS } from "./deployGate.mjs";
import { GATHER_JOB, isShipping } from "./deployShipping.mjs";

const NOW = 1_800_000_000_000;
const MIN = 60_000;
const act = (over = {}) =>
  decide({ mine: "a", head: "a", included: false, busy: false, headFailed: false, urgent: false, rerun: false, measuring: false, pushedAt: NOW, lastDeployAt: NOW - GAP_MS - MIN, ...over }, NOW);

test("앞 배포에서 30분이 지났거나 기록이 없으면 바로 올린다", () => {
  assert.equal(act().act, "go");
  assert.equal(act({ lastDeployAt: null }).act, "go");
});
test("30분이 지나지 않았으면 남은 만큼만 모은다", () => {
  const next = act({ lastDeployAt: NOW - 29 * MIN });
  assert.equal(next.act, "wait");
  assert.equal(next.ms, MIN);
  assert.match(next.why, /1분 남음/);
});
test("급한 표시가 있거나 다시 돌린 배포는 모으지 않고 측정도 기다리지 않는다", () => {
  assert.equal(act({ lastDeployAt: NOW - MIN, measuring: true, urgent: true }).act, "go");
  assert.equal(act({ included: true, rerun: true }).act, "go");
});
test("측정이 돌면 기다리되 끝없이 기다리지는 않는다", () => {
  assert.equal(act({ measuring: true }).act, "wait");
  assert.equal(act({ measuring: true, pushedAt: NOW - MEASURE_MS, lastDeployAt: NOW - GAP_MS - MEASURE_MS }).act, "go");
  // 모으느라 기다린 시간은 측정을 기다린 시간에 넣지 않는다.
  assert.equal(act({ measuring: true, pushedAt: NOW - MEASURE_MS, lastDeployAt: NOW - GAP_MS }).act, "wait");
});
test("더 새 커밋이 있으면 그 배포가 올릴 때까지 기다렸다가 성공으로 끝난다", () => {
  assert.equal(act({ head: "b", urgent: true }).act, "wait");
  assert.equal(act({ head: "b", included: true }).act, "done");
  assert.equal(act({ head: "b", included: true, rerun: true }).act, "done");
});
test("함께 올리려던 마지막 커밋이 실패하면 올라간 척하지 않는다", () => {
  assert.equal(act({ head: "b", headFailed: true }).act, "fail");
});
test("다른 배포가 올라가는 중이면 급해도 겹치지 않는다", () => {
  assert.equal(act({ busy: true, urgent: true }).act, "wait");
});
test("측정은 실제로 올라가는 배포만 기다린다. 모으는 배포까지 기다리면 서로 기다린다", async () => {
  const jobs = { 1: [{ name: GATHER_JOB, conclusion: null }], 2: [{ name: GATHER_JOB, conclusion: "success" }], 3: [] };
  const shipping = (...runs) => isShipping(runs, async (run) => jobs[run.id]);
  assert.equal(await shipping({ id: 1, status: "in_progress" }, { id: 3, status: "queued" }), false);
  assert.equal(await shipping({ id: 1, status: "in_progress" }, { id: 2, status: "in_progress" }), true);
  assert.equal(await shipping({ id: 2, status: "completed" }), false);
});
