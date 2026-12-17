#!/usr/bin/env node
/**
 * alter-eval 워크플로 첫 단계: 요청을 읽고 허용·하루 상한을 본 뒤 GITHUB_OUTPUT에 ok·set·only·failed_only·reply를 쓴다.
 * 거절이면 ok=false와 댓글로 남길 까닭(reply)만 쓴다.
 */
import fs from "node:fs";
import { DEFAULT_ALLOWED, DEFAULT_DAILY_CAP, SETS, countToday, kstDayStartIso, mayStart, parseCommand } from "./alterEvalRequest.mjs";

const env = process.env;
const out = (pairs) => {
  const text = Object.entries(pairs).map(([k, v]) => `${k}=${String(v).replace(/\n/g, " ")}`).join("\n");
  fs.appendFileSync(env.GITHUB_OUTPUT, `${text}\n`);
};

const main = async () => {
  let req;
  if (env.GITHUB_EVENT_NAME === "issue_comment") {
    req = parseCommand(env.COMMENT_BODY);
    if (!req) return out({ ok: false, reply: "" });
    const allowed = env.ALLOWED ? env.ALLOWED.split(",") : DEFAULT_ALLOWED;
    if (!mayStart({ login: env.COMMENT_USER, association: env.COMMENT_ASSOC, allowed })) {
      return out({ ok: false, reply: "측정을 시작할 수 없는 계정이에요. 허용된 계정만 /alter-eval을 쓸 수 있어요." });
    }
    if (req.errors.length) {
      return out({ ok: false, reply: `알 수 없는 값이 있어 시작하지 않았어요: ${req.errors.join(" ")} (쓸 수 있는 묶음: ${SETS.join(", ")})` });
    }
  } else {
    req = { set: SETS.includes(env.INPUT_SET) ? env.INPUT_SET : "baseline", only: env.INPUT_ONLY || "", failedOnly: env.INPUT_FAILED_ONLY === "true" };
    if (req.only && !/^[a-z0-9_,-]+$/i.test(req.only)) return out({ ok: false, reply: "" });
  }

  const cap = Number(env.DAILY_CAP) || DEFAULT_DAILY_CAP;
  const since = kstDayStartIso(Date.now());
  const res = await fetch(
    `${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}/actions/workflows/alter-eval.yml/runs?created=>=${since}&per_page=100`,
    { headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json" } }
  );
  const runs = res.ok ? (await res.json()).workflow_runs || [] : [];
  const today = countToday(runs, { since, currentId: Number(env.GITHUB_RUN_ID) });
  if (today >= cap) return out({ ok: false, reply: `오늘 측정 상한(${cap}회)에 닿아 시작하지 않았어요. 내일 다시 요청해 주세요.` });

  return out({ ok: true, set: req.set, only: req.only, failed_only: req.failedOnly, reply: "" });
};

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
