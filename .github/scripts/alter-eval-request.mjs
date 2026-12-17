#!/usr/bin/env node
/**
 * alter-eval 워크플로 첫 단계: 요청(손 실행 입력 또는 alter-eval-run 브랜치의 요청 파일)을 읽고 하루 상한을 본 뒤
 * GITHUB_OUTPUT에 ok·set·only·failed_only를 쓴다.
 */
import fs from "node:fs";
import { DEFAULT_DAILY_CAP, SETS, countToday, kstDayStartIso, parseCommand } from "./alterEvalRequest.mjs";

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
  }

  const cap = Number(env.DAILY_CAP) || DEFAULT_DAILY_CAP;
  const since = kstDayStartIso(Date.now());
  const res = await fetch(
    `${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}/actions/workflows/alter-eval.yml/runs?created=>=${since}&per_page=100`,
    { headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json" } }
  );
  const runs = res.ok ? (await res.json()).workflow_runs || [] : [];
  const today = countToday(runs, { since, currentId: Number(env.GITHUB_RUN_ID) });
  if (today >= cap) {
    console.log(`오늘 측정 상한(${cap}회)에 닿아 시작하지 않았어요.`);
    return out({ ok: false });
  }
  return out({ ok: true, set: req.set, only: req.only, failed_only: req.failedOnly });
};

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
