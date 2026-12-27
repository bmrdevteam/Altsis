/**
 * 시험 서버 배포 모으기를 실제 기록으로 돌린다. 판단은 deployGate.mjs가 한다.
 * 결과는 GITHUB_OUTPUT의 go=true|false. 묶여 올라간 커밋은 실제로 올라간 뒤에 go=false로 끝나, 회차가 success가 된다.
 */
import { appendFileSync } from "node:fs";
import { decide, URGENT_MARK } from "./deployGate.mjs";

const { GITHUB_API_URL = "https://api.github.com", GITHUB_REPOSITORY: REPO, GITHUB_TOKEN, GITHUB_SHA: MINE, GITHUB_REF_NAME: BRANCH, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_OUTPUT, DEPLOY_ENV, WORKFLOW_FILE } = process.env;
const DEADLINE_MS = 5 * 3600_000;
const startedAt = Date.now();

const api = async (path) => {
  const response = await fetch(`${GITHUB_API_URL}/repos/${REPO}/${path}`, {
    headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: "application/vnd.github+json" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`${path.split("?")[0]} ${response.status}`);
  return response.json();
};

/** 마지막으로 실제로 올라간 배포. 배포 잡의 environment가 남기는 기록을 본다. */
const lastDeploy = async () => {
  for (const one of await api(`deployments?environment=${DEPLOY_ENV}&per_page=5`)) {
    const done = (await api(`deployments/${one.id}/statuses?per_page=10`)).find((status) => status.state === "success");
    if (done) return { sha: one.sha, at: Date.parse(done.created_at) };
  }
  return null;
};

const readState = async () => {
  const last = await lastDeploy();
  const head = (await api(`git/ref/heads/${BRANCH}`)).object.sha;
  const included = last ? ["ahead", "identical"].includes((await api(`compare/${MINE}...${last.sha}?per_page=1`)).status) : false;
  const { workflow_runs: runs } = await api(`actions/workflows/${WORKFLOW_FILE}/runs?branch=${BRANCH}&per_page=20`);
  const active = runs.filter((run) => String(run.id) !== GITHUB_RUN_ID && run.status !== "completed");
  let busy = false;
  for (const run of active) {
    const { jobs } = await api(`actions/runs/${run.id}/jobs`);
    if (jobs.some((job) => job.name === "모으기" && job.conclusion === "success")) busy = true;
  }
  const isHead = head === MINE;
  const headRun = runs.find((run) => run.head_sha === head);
  let urgent = false;
  let measuring = false;
  if (isHead) {
    const commits = last ? (await api(`compare/${last.sha}...${head}?per_page=100`)).commits : [await api(`commits/${head}`)];
    urgent = commits.some((one) => one.commit.message.includes(URGENT_MARK));
    measuring = (await api("actions/workflows/alter-eval.yml/runs?status=in_progress&per_page=1")).total_count > 0;
  }
  return {
    mine: MINE, head, included, busy, urgent, measuring,
    headFailed: ["failure", "cancelled", "timed_out"].includes(headRun?.conclusion),
    rerun: Number(GITHUB_RUN_ATTEMPT) > 1,
    pushedAt: startedAt,
    lastDeployAt: last ? last.at : null,
  };
};

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const finish = (go) => appendFileSync(GITHUB_OUTPUT, `go=${go}\n`);

let said = "";
let failures = 0;
await sleep(20_000); // 바로 앞에 출발한 배포의 기록이 남을 틈
for (;;) {
  let next;
  try {
    next = decide(await readState());
    failures = 0;
  } catch (error) {
    failures += 1;
    console.log(`기록을 읽지 못했습니다(${failures}번째): ${error.message}`);
    if (failures >= 10) throw error;
    next = { act: "wait", why: "", ms: 60_000 };
  }
  if (next.why && next.why !== said) console.log(`${new Date().toISOString()} ${next.why}`);
  said = next.why || said;
  if (next.act === "go") { finish(true); break; }
  if (next.act === "done") { finish(false); break; }
  if (next.act === "fail") { console.log(`::error::${next.why}`); process.exit(1); }
  if (Date.now() - startedAt > DEADLINE_MS) { console.log("::error::다섯 시간을 기다려도 올리지 못했습니다"); process.exit(1); }
  await sleep(next.ms);
}
