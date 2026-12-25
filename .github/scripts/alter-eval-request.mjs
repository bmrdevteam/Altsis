#!/usr/bin/env node
/**
 * alter-eval 워크플로 첫 단계: 요청(손 실행 입력 또는 alter-eval-run 브랜치의 요청 파일)을 읽고 오늘 쓴 비용을 찍은 뒤
 * GITHUB_OUTPUT에 ok·set·only·failed_only를 쓴다.
 */
import fs from "node:fs";
import { SETS, altFromLog, countToday, estimateAlt, kstDayStartIso, measureRan, parseCommand, spentToday } from "./alterEvalRequest.mjs";

const REQUEST_FILE = ".github/alter-eval-request";

const env = process.env;
const out = (pairs) => {
  const text = Object.entries(pairs).map(([k, v]) => `${k}=${String(v).replace(/\n/g, " ")}`).join("\n");
  fs.appendFileSync(env.GITHUB_OUTPUT, `${text}\n`);
};

const main = async () => {
  let req;
  if (env.GITHUB_EVENT_NAME === "push") {
    // alter-eval-run 브랜치에 올린 요청 파일의 첫 줄.
    req = parseCommand(fs.existsSync(REQUEST_FILE) ? fs.readFileSync(REQUEST_FILE, "utf8") : "");
    if (!req || req.errors.length) {
      console.log(`요청 파일을 읽지 못했어요: ${req?.errors?.join(" ") || "첫 줄이 /alter-eval이 아님"} (묶음: ${SETS.join(", ")})`);
      return out({ ok: false });
    }
  } else {
    req = { set: SETS.includes(env.INPUT_SET) ? env.INPUT_SET : "baseline", only: env.INPUT_ONLY || "", failedOnly: env.INPUT_FAILED_ONLY === "true" };
    if (req.only && !/^[a-z0-9_,-]+$/i.test(req.only)) return out({ ok: false });
    // 손 실행의 모델·강도도 요청 파일과 같은 검사를 거친다.
    const extra = parseCommand(`/alter-eval${env.INPUT_MODEL ? ` model=${env.INPUT_MODEL}` : ""}${env.INPUT_EFFORT ? ` effort=${env.INPUT_EFFORT}` : ""}`);
    if (extra.errors.length) return out({ ok: false });
    Object.assign(req, extra.model ? { model: extra.model } : {}, extra.effort ? { effort: extra.effort } : {});
  }

  // 하루 상한은 없다(2026-12-26 사용자). 얼마나 썼는지 알 수 있게 오늘 쓴 비용만 센다.
  const since = kstDayStartIso(Date.now());
  const api = (path) => fetch(`${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}${path}`, { headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json" } });
  const res = await api(`/actions/workflows/alter-eval.yml/runs?created=>=${since}&per_page=100`);
  const runs = res.ok ? (await res.json()).workflow_runs || [] : [];
  // 끝난 실행은 측정 단계가 돌았는지 job으로 보고(건너뛴 실행은 세지 않음), 돌았으면 로그의 진행 줄로 쓴 Alt를 읽는다.
  const ran = new Map();
  const alt = new Map();
  for (const run of runs.filter((r) => r.status === "completed" && r.created_at >= since).slice(0, 30)) {
    const jobs = await api(`/actions/runs/${run.id}/jobs`);
    const list = jobs.ok ? (await jobs.json()).jobs || [] : null;
    ran.set(run.id, list ? measureRan(list) : true);
    if (!list) continue;
    if (!ran.get(run.id)) alt.set(run.id, 0);
    else if (list[0]?.id) {
      const log = await api(`/actions/jobs/${list[0].id}/logs`);
      if (log.ok) alt.set(run.id, altFromLog(await log.text()));
    }
  }
  const today = countToday(runs, { since, currentId: Number(env.GITHUB_RUN_ID), measured: (run) => ran.get(run.id) ?? true });
  const spent = spentToday(runs, { since, currentId: Number(env.GITHUB_RUN_ID), altOf: (run) => alt.get(run.id) ?? null });
  const need = estimateAlt(req);
  console.log(`오늘 쓴 측정 비용 ${spent.toFixed(2)} Alt, 이번 어림 ${need} Alt (오늘 ${today}회 돎, 상한 없음)`);
  return out({ ok: true, set: req.set, only: req.only, failed_only: req.failedOnly, model: req.model || "", effort: req.effort || "" });
};

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
