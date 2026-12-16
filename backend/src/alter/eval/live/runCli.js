#!/usr/bin/env node
/**
 * 실제 서버에서 Alter를 재는 명령줄 도구. 브라우저를 손으로 움직이지 않고 질문 목록을 돌려 결과를 파일로 남긴다.
 *
 *   cd backend
 *   node src/alter/eval/live/runCli.js --base https://next.altsis.org --academy alt --school 햇살 \
 *     --set baseline --out ~/alter-eval.json   (묶음: cases/index.js, 다른 JSON은 --cases 파일)
 * 채점은 qualityScore.checkCase 하나로 한다(측정 화면의 /alter/eval/score와 같은 채점기).
 *
 * 아이디와 비밀번호는 터미널에서 묻는다(비밀번호는 화면에 보이지 않음). 파일이나 기록에 남기지 않는다.
 * 대화는 저장하지 않고(persist: false), 확인 카드는 만들어져도 누르지 않으므로 아무것도 바뀌지 않는다.
 * 여러 턴 문제(turns)는 앞 턴의 실제 답을 다음 턴 기록(history)으로 넘긴다.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { EVAL_CASE_SETS } from "./cases/index.js";
import { FAMILIES } from "./cases/baseline.js";
import { parseSse } from "./liveEval.js";
import { checkCase, judgePacket, summarizeQuality } from "./qualityScore.js";

const argOf = (name, fallback = "") => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const expandHome = (p) => (p.startsWith("~/") ? path.join(os.homedir(), p.slice(2)) : p);

let rl = null;
let muted = false;
const lines = [];
const waiting = [];
/** 한 입력기로 차례로 묻는다(파이프로 미리 들어온 줄도 잃지 않게). 비밀번호는 화면에 찍지 않는다. */
const ask = (question, hidden = false) => {
  if (!rl) {
    rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
    const write = rl._writeToOutput?.bind(rl);
    rl._writeToOutput = (s) => {
      if (!muted && write) write(s);
    };
    rl.on("line", (line) => {
      const next = waiting.shift();
      if (next) next(line);
      else lines.push(line);
    });
  }
  process.stdout.write(question);
  muted = hidden;
  return new Promise((resolve) => {
    const done = (line) => {
      muted = false;
      if (hidden) process.stdout.write("\n");
      resolve(String(line).trim());
    };
    if (lines.length) done(lines.shift());
    else waiting.push(done);
  });
};

/** 로그인 응답의 Set-Cookie를 다음 요청의 Cookie로. */
const cookieOf = (res) => {
  const list = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [res.headers.get("set-cookie") || ""];
  return list
    .filter(Boolean)
    .map((c) => c.split(";")[0])
    .join("; ");
};

const main = async () => {
  const base = argOf("base", "https://next.altsis.org").replace(/\/$/, "");
  const academyId = argOf("academy") || (await ask("학원 아이디: "));
  const schoolWord = argOf("school", "");
  const casesPath = argOf("cases") ? expandHome(argOf("cases")) : "";
  const outPath = expandHome(argOf("out", path.join(os.homedir(), `alter-eval-${Date.now()}.json`)));
  const only = argOf("only", "");
  const file = casesPath ? JSON.parse(fs.readFileSync(casesPath, "utf8")) : EVAL_CASE_SETS[argOf("set", "haetsal")];
  if (!file) throw new Error("문제 묶음을 찾지 못함");
  const cases = (file.cases || file).filter((c) => !only || only.split(",").includes(c.id));

  const userId = await ask("아이디: ");
  const password = await ask("비밀번호: ", true);
  rl?.close();
  const login = await fetch(`${base}/api/users/login/local`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ academyId, userId, password }),
  });
  if (!login.ok) throw new Error(`로그인 실패(HTTP ${login.status})`);
  const cookie = cookieOf(login);
  const get = async (p) => {
    const res = await fetch(`${base}/api${p}`, { headers: { Cookie: cookie } });
    if (!res.ok) throw new Error(`${p}: HTTP ${res.status}`);
    return res.json();
  };

  let seasonId = argOf("season", "");
  if (!seasonId) {
    const { user } = await get("/users/current");
    const school = (user?.schools || []).find((s) => !schoolWord || String(s.schoolName || "").includes(schoolWord));
    if (!school) throw new Error(`학교를 찾지 못함: ${schoolWord}`);
    const { seasons = [] } = await get(`/seasons?school=${school.school}`);
    const season = seasons.find((s) => s.isActivated) || seasons[seasons.length - 1];
    if (!season) throw new Error("학기를 찾지 못함");
    seasonId = String(season._id);
    console.log(`학교: ${school.schoolName} · 학기: ${season.year || ""} ${season.term || ""}`);
  }

  const turnOnce = async (message, history, testCase) => {
    const started = Date.now();
    const res = await fetch(`${base}/api/ai/alter`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream", Cookie: cookie },
      body: JSON.stringify({
        season: seasonId,
        skill: "agent",
        message,
        history,
        context: { pageType: testCase.pageType || "calendar", ...(testCase.context || {}) },
        persist: false,
      }),
    });
    const raw = await res.text();
    const events = parseSse(raw);
    let done = events.find((e) => e.event === "done")?.data || null;
    let error = events.find((e) => e.event === "error")?.data?.message || "";
    if (!done && !error) {
      try {
        done = JSON.parse(raw);
      } catch {
        error = `HTTP ${res.status}`;
      }
    }
    const steps = events.filter((e) => e.event === "step").map((e) => e.data?.message).filter(Boolean);
    // 도구가 돌려준 요약(판정 세션이 답의 숫자를 도구 결과와 대조한다).
    const tools = events
      .filter((e) => e.event === "tool" && e.data?.status === "done" && e.data?.name)
      .map((e) => ({ name: e.data.name, summary: String(e.data.summary || "").slice(0, 400) }));
    return { done, error, steps, tools, ms: Date.now() - started };
  };

  const results = [];
  for (const testCase of cases) {
    const messages = testCase.turns || [testCase.message];
    const history = [...(testCase.history || [])];
    const turns = [];
    let last = { done: null, error: "" };
    for (const message of messages) {
      last = await turnOnce(message, history, testCase);
      const answer = String(last.done?.message ?? last.done?.text ?? "");
      turns.push({
        message,
        answer,
        steps: last.steps,
        tools: last.tools,
        confirmation: last.done?.confirmation
          ? {
              skill: last.done.confirmation.skillId || last.done.confirmation.skill,
              summary: last.done.confirmation.summary,
              details: last.done.confirmation.details,
              steps: last.done.confirmation.steps,
            }
          : undefined,
        ask: last.done?.ask?.question,
        draft: last.done?.draft
          ? { kind: last.done.draft.kind, title: last.done.draft.title, content: String(last.done.draft.content || "").slice(0, 4000) }
          : undefined,
        model: last.done?.model || undefined,
        tokens: Number(last.done?.tokenUsage?.total || last.done?.tokenUsage?.totalTokens || 0) || 0,
        toolSteps: Number(last.done?.toolSteps) || 0,
        stop: last.done?.stop?.rule || undefined,
        ms: last.ms,
        error: last.error || undefined,
      });
      history.push({ role: "user", content: message }, { role: "assistant", content: answer || last.done?.confirmation?.summary || "" });
      if (last.error) break;
    }
    const run = {
      tokens: turns.reduce((sum, t) => sum + (t.tokens || 0), 0),
      toolSteps: turns.reduce((sum, t) => sum + (t.toolSteps || 0), 0),
      stop: turns.map((t) => t.stop).filter(Boolean).pop() || "",
    };
    const score = checkCase(testCase, { done: last.done, error: last.error, ...run });
    const packet = judgePacket(testCase, { done: last.done, error: last.error, tools: score.tools });
    results.push({ ...score, from: testCase.from, check: testCase.check, turns, packet });
    const cost = `${score.alt} Alt · 단계 ${score.toolSteps}${score.stop ? ` · 멈춤 ${score.stop}` : ""}`;
    console.log(`${score.pass ? "✓" : "✗"} ${testCase.id} (${cost})${score.reasons.length ? ` — ${score.reasons.join(", ")}` : ""}`);
  }

  const summary = summarizeQuality(results, FAMILIES);
  const models = [...new Set(results.flatMap((r) => r.turns.map((t) => t.model)).filter(Boolean))];
  fs.writeFileSync(outPath, JSON.stringify({ base, set: argOf("set", "haetsal"), models, ranAt: new Date().toISOString(), summary, results }, null, 2));
  console.log(`\n통과 ${summary.passRate}% (${summary.cases}문제) · ${summary.alt} Alt · 도구 단계 ${summary.toolSteps}\n결과 파일: ${outPath}`);
};

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
