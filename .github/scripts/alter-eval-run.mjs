#!/usr/bin/env node
/**
 * alter-eval 워크플로 둘째 단계: 시험 서버에 로그인해 서버 측정(POST /api/ai/alter/eval/runs)을 시작하고
 * 끝날 때까지 기다린 뒤 작은 요약만 낸다. 답 원문은 시험 서버에 남고 이 로그(공개)에는 찍지 않는다.
 *
 * 비밀값: ALTER_EVAL_USER_ID·ALTER_EVAL_PASSWORD(측정용 관리자). 저장소 변수: ALTER_EVAL_ACADEMY, ALTER_EVAL_SCHOOL,
 * ALTER_EVAL_BASE(기본 https://next.altsis.org). 입력: EVAL_SET, EVAL_ONLY, EVAL_FAILED_ONLY.
 * 시험 백엔드가 반영 중이면 끝날 때까지 기다린 뒤 시작한다(반영 중 턴은 끊긴다). 도중에 반영으로 멈추면 이어 돌린다.
 * 요약은 GITHUB_STEP_SUMMARY와 alter-eval-summary.md(이슈에 옮겨 붙일 때 쓰는 글)에 쓴다.
 */
import fs from "node:fs";
import { formatSummary } from "./alterEvalSummary.mjs";
import { sealForKey } from "./alterEvalSeal.mjs";
import { isShipping } from "./deployShipping.mjs";

const PUBKEY_FILE = ".github/alter-eval-pubkey.pem";
const SEALED_FILE = "alter-eval-raw.sealed.json";

const env = process.env;
const base = (env.ALTER_EVAL_BASE || "https://next.altsis.org").replace(/\/$/, "");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const POLL_MS = 30_000;
const MAX_WAIT_MS = 140 * 60_000;

const github = async (path) => {
  const res = await fetch(`${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}/actions/${path}`, {
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json" },
  });
  return res.ok ? res.json() : {};
};

const deployRunning = async () =>
  isShipping((await github("workflows/test-backend-pipeline.yml/runs?per_page=10")).workflow_runs || [], async (run) => (await github(`runs/${run.id}/jobs`)).jobs || []);

// 잴 때만 켠 서버(alter-eval-local.yml)에는 배포가 없다.
const local = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::|$)/.test(base);

const waitForDeploy = async () => {
  if (local) return;
  for (let i = 0; i < 40 && (await deployRunning()); i += 1) {
    console.log("시험 백엔드 반영 중이라 기다립니다.");
    await sleep(POLL_MS);
  }
};

const cookieOf = (res) =>
  (typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [res.headers.get("set-cookie") || ""])
    .filter(Boolean)
    .map((c) => c.split(";")[0])
    .join("; ");

/** 새 회차를 시작한다. */
const startRun = async (call, season) => {
  const started = await call("/ai/alter/eval/runs", {
    method: "POST",
    body: JSON.stringify({
      season: season._id,
      set: env.EVAL_SET || "baseline",
      only: env.EVAL_ONLY || "",
      failedOnly: env.EVAL_FAILED_ONLY === "true",
      ...(env.EVAL_MODEL ? { model: env.EVAL_MODEL } : {}),
      ...(env.EVAL_EFFORT ? { effort: env.EVAL_EFFORT } : {}),
      ...(env.EVAL_TOOLS ? { tools: env.EVAL_TOOLS } : {}),
      ...(env.EVAL_TIER ? { tier: env.EVAL_TIER } : {}),
      ...(env.EVAL_UPPER ? { upper: env.EVAL_UPPER } : {}),
    }),
  });
  const { run } = started;
  const ai = run.ai ? ` · ${[run.ai.model, run.ai.effort && `추론 강도 ${run.ai.effort}`, run.ai.tools && `Gemini 도구 ${run.ai.tools}`, run.ai.tier && `초안 승급 ${run.ai.upper || run.ai.tier}`].filter(Boolean).join(" · ")}` : "";
  console.log(`회차 ${run.id} 시작: ${run.set} ${run.total}문제${run.reused ? `(다시 쓴 결과 ${run.reused})` : ""}${ai}`);

  return started;
};

const main = async () => {
  for (const key of ["ALTER_EVAL_USER_ID", "ALTER_EVAL_PASSWORD", "ALTER_EVAL_ACADEMY", "ALTER_EVAL_SCHOOL"]) {
    if (!env[key]) throw new Error(`${key}가 없어요(저장소 비밀값·변수).`);
  }
  await waitForDeploy();
  const login = await fetch(`${base}/api/users/login/local`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // 붙여 넣은 비밀값 끝의 줄바꿈·공백은 빼고 보낸다.
    body: JSON.stringify({
      academyId: env.ALTER_EVAL_ACADEMY.trim(),
      userId: env.ALTER_EVAL_USER_ID.trim(),
      password: env.ALTER_EVAL_PASSWORD.trim(),
    }),
  });
  if (!login.ok) {
    // 서버 메시지는 값이 아닌 까닭 키(학원 없음·사용자 없음·비밀번호 틀림 등)라 공개 로그에 찍어도 된다.
    const why = await login.json().then((b) => String(b?.message || "").slice(0, 80), () => "");
    throw new Error(`로그인 실패(HTTP ${login.status}${why ? `, ${why}` : ""})`);
  }
  const cookie = cookieOf(login);
  const call = async (path, init = {}) => {
    const res = await fetch(`${base}/api${path}`, { ...init, headers: { "Content-Type": "application/json", Cookie: cookie, ...(init.headers || {}) } });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(`${path}: ${body.message || `HTTP ${res.status}`}`), { status: res.status });
    return body;
  };

  const { user } = await call("/users/current");
  const school = (user?.schools || []).find((s) => String(s.schoolName || "").includes(env.ALTER_EVAL_SCHOOL));
  if (!school) throw new Error("측정 학교를 찾지 못했어요.");
  const { seasons = [] } = await call(`/seasons?school=${school.school}`);
  const season = seasons.find((s) => s.isActivated) || seasons[seasons.length - 1];
  if (!season) throw new Error("측정 학기를 찾지 못했어요.");

  // export=<회차 id>: 새로 돌리지 않고 끝난 회차의 답만 잠가 남긴다.
  const run = env.EVAL_EXPORT_RUN
    ? (await call(`/ai/alter/eval/runs/${env.EVAL_EXPORT_RUN}`)).run
    : (await startRun(call, season)).run;
  if (env.EVAL_EXPORT_RUN) console.log(`회차 ${run.id} 답만 다시 내보냅니다.`);
  const started = Date.now();
  let view = run;
  let resumes = 0;
  while (!env.EVAL_EXPORT_RUN && Date.now() - started < MAX_WAIT_MS) {
    await sleep(POLL_MS);
    try {
      view = (await call(`/ai/alter/eval/runs/${run.id}`)).run;
    } catch (err) {
      console.log(`상태 읽기 실패(${err.message}), 다시 봅니다.`); // 반영 중이면 잠깐 끊긴다.
      continue;
    }
    console.log(`${view.done}/${view.total} · 통과 ${view.passed} · ${view.runAlt} Alt`);
    if (view.status === "interrupted" && resumes < 3) {
      await waitForDeploy();
      resumes += 1;
      view = (await call("/ai/alter/eval/runs", { method: "POST", body: JSON.stringify({ resume: run.id }) })).run;
      console.log(`서버가 다시 떠서 남은 문제를 이어 돌립니다(${resumes}번째).`);
      continue;
    }
    if (view.status !== "running") break;
  }

  // 공개 키 파일이 브랜치에 있으면 모든 답을 그 키로 잠가 아티팩트로 남긴다(따로 채점하는 세션만 연다). 로그에는 답이 없다.
  if (fs.existsSync(PUBKEY_FILE) && view.status === "done") {
    try {
      const { run: all } = await call(`/ai/alter/eval/runs/${run.id}?detail=all`);
      const sealed = JSON.stringify(sealForKey(fs.readFileSync(PUBKEY_FILE, "utf8"), JSON.stringify(all)));
      fs.writeFileSync(SEALED_FILE, sealed);
      // 아티팩트 저장소에 닿지 못하는 채점 쪽을 위해 같은 잠근 글을 로그에도 줄로 나눠 찍는다(잠겨 있어 공개 로그여도 읽을 수 없다).
      console.log("::group::잠근 답");
      for (let i = 0; i < sealed.length; i += 8000) console.log(`SEALED ${sealed.slice(i, i + 8000)}`);
      console.log("::endgroup::");
      console.log("모든 답을 잠가 아티팩트와 로그에 남겼어요(공개 키 파일).");
    } catch (err) {
      console.log(`답 내보내기 실패(${err.message})`);
    }
  }
  const text = formatSummary(view, { base });
  fs.writeFileSync("alter-eval-summary.md", text);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, `${text}\n`);
  console.log(`\n${text}`);
  if (view.status !== "done") process.exitCode = 1;
};

main().catch((err) => {
  const text = `Alter 측정을 마치지 못했어요: ${err.message || err}`;
  fs.writeFileSync("alter-eval-summary.md", text);
  console.error(text);
  process.exit(1);
});
