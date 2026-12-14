/**
 * Alter 측정 화면(관리자 개발 화면). 서버의 문제 목록을 지금 로그인한 계정으로 차례로 보내고 답을 글로 보여 준다.
 * 대화는 저장하지 않고(persist: false) 확인 카드는 누르지 않으므로 아무것도 바뀌지 않는다.
 * 주소 끝에 ?run=1 을 붙이면 바로 시작하고, &only=id1,id2 로 일부만 돌린다.
 */
import { useAuth } from "contexts/authContext";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import RoutingEval from "./RoutingEval";

type Expect = {
  notCannot?: boolean;
  anyOf?: string[];
  noConfirmOf?: string[];
  textIncludes?: string[];
  textExcludes?: string[];
  maxAlt?: number;
  maxToolSteps?: number;
};
type EvalCase = {
  id: string;
  message?: string;
  turns?: string[];
  check?: string;
  pageType?: string;
  context?: Record<string, unknown>;
  expect?: Expect;
};
type Done = {
  message?: string;
  text?: string;
  ask?: { question?: string };
  draft?: { kind?: string; title?: string };
  confirmation?: { skillId?: string; skill?: string; summary?: string };
  tokenUsage?: { total?: number; totalTokens?: number };
  toolSteps?: number;
  stop?: { rule?: string; tool?: string; count?: number };
};
/** 여러 턴 문제의 합. 비용은 Alt(1 Alt = 10,000 토큰), 단계는 도구 호출 수. */
type Run = { tokens: number; toolSteps: number; stop: string };

const TOKENS_PER_ALT = 10000;
/** 문제마다 정하지 않았을 때의 비용 상한(백엔드 eval/live/liveEval.js DEFAULT_MAX_ALT와 같은 값). */
const DEFAULT_MAX_ALT = 5;
const altOf = (tokens: number) => Math.round((tokens / TOKENS_PER_ALT) * 100) / 100;

const api = () => `${process.env.REACT_APP_SERVER_URL}/api/ai`;
const CANNOT_RE =
  /(대신\s*할\s*수\s*없|할\s*수\s*없(어요|습니다|는\s*기능)|하실\s*수\s*없|지원하지\s*않|기능이\s*없|기능은\s*없|불가능합니다|못\s*해요|못\s*합니다|도와드릴\s*수\s*없)/;

const parseSse = (raw: string) =>
  raw
    .split("\n\n")
    .map((block) => {
      const event = /^event: (.+)$/m.exec(block)?.[1];
      const data = /^data: (.*)$/m.exec(block)?.[1];
      if (!event) return null;
      try {
        return { event, data: data ? JSON.parse(data) : null };
      } catch {
        return { event, data: null };
      }
    })
    .filter(Boolean) as { event: string; data: Done | null }[];

const outcomesOf = (done: Done | null) => {
  const out: string[] = [];
  if (!done) return out;
  if (done.ask) out.push("ask");
  if (done.draft?.kind) out.push(`draft:${done.draft.kind}`);
  const skill = done.confirmation?.skillId || done.confirmation?.skill;
  if (skill) out.push(`confirm:${skill}`);
  if (!out.length && String(done.message ?? done.text ?? "").trim()) out.push("text");
  return out;
};

const reasonsOf = (e: Expect, done: Done | null, error: string, run: Run) => {
  if (error || !done) return [`오류: ${error || "답 없음"}`];
  const reasons: string[] = [];
  const answer = String(done.message ?? done.text ?? "");
  const said = `${answer} ${done.confirmation?.summary || ""} ${done.ask?.question || ""}`;
  const outcomes = outcomesOf(done);
  if (e.notCannot && CANNOT_RE.test(answer) && !done.draft && !done.confirmation && !done.ask) reasons.push("못 한다고 답함");
  if (e.anyOf && !e.anyOf.some((o) => outcomes.includes(o))) reasons.push(`기대한 결과 아님(${outcomes.join(",") || "없음"})`);
  for (const s of e.noConfirmOf || []) if (outcomes.includes(`confirm:${s}`)) reasons.push(`${s} 카드를 냄`);
  for (const w of e.textIncludes || []) if (!said.includes(w)) reasons.push(`'${w}' 없음`);
  for (const w of e.textExcludes || []) if (said.includes(w)) reasons.push(`'${w}' 나옴`);
  const alt = altOf(run.tokens);
  const maxAlt = e.maxAlt ?? DEFAULT_MAX_ALT;
  if (alt > maxAlt) reasons.push(`비용 ${alt} Alt > 상한 ${maxAlt}`);
  if (e.maxToolSteps !== undefined && run.toolSteps > e.maxToolSteps) reasons.push(`도구 단계 ${run.toolSteps} > ${e.maxToolSteps}`);
  if (run.stop === "same_call" || run.stop === "all_failed") reasons.push(`고리 멈춤(${run.stop})`);
  return reasons;
};

const clip = (s: string, n: number) => {
  const flat = String(s || "").replace(/\s+/g, " ").trim();
  return flat.length > n ? `${flat.slice(0, n)}…` : flat;
};

const AlterEval = () => {
  const { currentSeason } = useAuth();
  const [params] = useSearchParams();
  const [log, setLog] = useState<string[]>([]);
  const [status, setStatus] = useState("대기");
  const started = useRef(false);

  const run = async () => {
    const seasonId = currentSeason?._id;
    if (started.current || !seasonId) return;
    started.current = true;
    setLog([]);
    const write = (line: string) => setLog((prev) => [...prev, line]);
    const only = (params.get("only") || "").split(",").filter(Boolean);
    const res = await fetch(`${api()}/alter/eval/cases?set=${params.get("set") || "haetsal"}`, { credentials: "include" });
    if (!res.ok) {
      setStatus(`문제 목록을 못 읽음(HTTP ${res.status})`);
      started.current = false;
      return;
    }
    const cases: EvalCase[] = ((await res.json()).cases || []).filter((c: EvalCase) => !only.length || only.includes(c.id));
    let pass = 0;
    let tokens = 0;
    let toolStepsAll = 0;
    const stops: Record<string, number> = {};
    for (let i = 0; i < cases.length; i += 1) {
      const c = cases[i];
      setStatus(`진행 ${i + 1}/${cases.length}: ${c.id}`);
      const history: { role: string; content: string }[] = [];
      const lines: string[] = [];
      let done: Done | null = null;
      let error = "";
      const run: Run = { tokens: 0, toolSteps: 0, stop: "" };
      for (const message of c.turns || [c.message || ""]) {
        done = null;
        error = "";
        const t0 = Date.now();
        try {
          const r = await fetch(`${api()}/alter`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
            body: JSON.stringify({
              season: seasonId,
              skill: "agent",
              message,
              history,
              context: { pageType: c.pageType || "calendar", ...(c.context || {}) },
              persist: false,
            }),
          });
          const raw = await r.text();
          const events = parseSse(raw);
          done = events.find((e) => e.event === "done")?.data || null;
          error = events.find((e) => e.event === "error")?.data?.message || "";
          if (!done && !error) {
            try {
              done = JSON.parse(raw);
            } catch {
              error = `HTTP ${r.status}`;
            }
          }
          const steps = events.filter((e) => e.event === "step").map((e) => e.data?.message).filter(Boolean);
          const answer = String(done?.message ?? done?.text ?? "");
          const used = Number(done?.tokenUsage?.total || done?.tokenUsage?.totalTokens || 0) || 0;
          tokens += used;
          run.tokens += used;
          run.toolSteps += Number(done?.toolSteps) || 0;
          if (done?.stop?.rule) run.stop = done.stop.rule;
          lines.push(`  Q: ${message}`);
          if (steps.length) lines.push(`  단계: ${clip(steps.join(" > "), 240)}`);
          const skill = done?.confirmation?.skillId || done?.confirmation?.skill;
          if (skill) lines.push(`  카드(${skill}): ${clip(done?.confirmation?.summary || "", 400)}`);
          if (done?.ask?.question) lines.push(`  되물음: ${clip(done.ask.question, 200)}`);
          if (done?.draft?.kind) lines.push(`  초안(${done.draft.kind}): ${clip(done.draft.title || "", 80)}`);
          lines.push(`  답: ${clip(answer, 700)}`);
          const stopped = done?.stop?.rule ? `, 멈춤 ${done.stop.rule}${done.stop.tool ? `(${done.stop.tool})` : ""}` : "";
          lines.push(
            `  (${Math.round((Date.now() - t0) / 1000)}초, ${altOf(used)} Alt, 도구 단계 ${Number(done?.toolSteps) || 0}${stopped})`
          );
          history.push({ role: "user", content: message }, { role: "assistant", content: answer || done?.confirmation?.summary || "" });
        } catch (err) {
          error = (err as Error)?.message || String(err);
        }
        if (error) break;
      }
      const reasons = reasonsOf(c.expect || {}, done, error, run);
      if (!reasons.length) pass += 1;
      toolStepsAll += run.toolSteps;
      if (run.stop) stops[run.stop] = (stops[run.stop] || 0) + 1;
      const cost = `${altOf(run.tokens)} Alt · 단계 ${run.toolSteps}`;
      write(`[${c.id}] ${reasons.length ? `✗ ${reasons.join(", ")}` : "✓"} (${cost})${c.check ? ` · 볼 점: ${c.check}` : ""}`);
      lines.forEach(write);
    }
    const stopLine = Object.entries(stops)
      .map(([rule, n]) => `${rule} ${n}`)
      .join(", ");
    write(
      `합계: ${pass}/${cases.length} 통과 · ${altOf(tokens)} Alt · 도구 단계 ${toolStepsAll}${stopLine ? ` · 멈춤 ${stopLine}` : ""}`
    );
    setStatus("완료");
    started.current = false;
  };

  useEffect(() => {
    if (params.get("run") === "1" && currentSeason?._id) void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSeason?._id]);

  return (
    <div style={{ padding: 24 }}>
      <h2>Alter 측정</h2>
      <p>대화는 저장하지 않고 카드는 누르지 않습니다.</p>
      <button type="button" onClick={() => void run()}>
        측정 시작
      </button>
      <p role="status">상태: {status}</p>
      <pre aria-label="측정 결과" style={{ whiteSpace: "pre-wrap", fontSize: 13 }}>
        {log.join("\n")}
      </pre>
      <RoutingEval />
    </div>
  );
};

export default AlterEval;
