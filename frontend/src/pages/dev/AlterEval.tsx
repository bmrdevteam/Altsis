/**
 * Alter 측정 화면(관리자 개발 화면). 서버의 문제 목록을 지금 로그인한 계정으로 차례로 보내고 답을 글로 보여 준다.
 * 대화는 저장하지 않고(persist: false) 확인 카드는 누르지 않으므로 아무것도 바뀌지 않는다.
 * 주소 끝에 ?run=1 을 붙이면 바로 시작하고, &only=id1,id2 로 일부만 돌린다.
 */
import { useAuth } from "contexts/authContext";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

type Expect = {
  notCannot?: boolean;
  anyOf?: string[];
  noConfirmOf?: string[];
  textIncludes?: string[];
  textExcludes?: string[];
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
};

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

const reasonsOf = (e: Expect, done: Done | null, error: string) => {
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
    for (let i = 0; i < cases.length; i += 1) {
      const c = cases[i];
      setStatus(`진행 ${i + 1}/${cases.length}: ${c.id}`);
      const history: { role: string; content: string }[] = [];
      const lines: string[] = [];
      let done: Done | null = null;
      let error = "";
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
          lines.push(`  Q: ${message}`);
          if (steps.length) lines.push(`  단계: ${clip(steps.join(" > "), 240)}`);
          const skill = done?.confirmation?.skillId || done?.confirmation?.skill;
          if (skill) lines.push(`  카드(${skill}): ${clip(done?.confirmation?.summary || "", 400)}`);
          if (done?.ask?.question) lines.push(`  되물음: ${clip(done.ask.question, 200)}`);
          if (done?.draft?.kind) lines.push(`  초안(${done.draft.kind}): ${clip(done.draft.title || "", 80)}`);
          lines.push(`  답: ${clip(answer, 700)}`);
          lines.push(`  (${Math.round((Date.now() - t0) / 1000)}초, 토큰 ${used})`);
          history.push({ role: "user", content: message }, { role: "assistant", content: answer || done?.confirmation?.summary || "" });
        } catch (err) {
          error = (err as Error)?.message || String(err);
        }
        if (error) break;
      }
      const reasons = reasonsOf(c.expect || {}, done, error);
      if (!reasons.length) pass += 1;
      write(`[${c.id}] ${reasons.length ? `✗ ${reasons.join(", ")}` : "✓"}${c.check ? ` · 볼 점: ${c.check}` : ""}`);
      lines.forEach(write);
    }
    write(`합계: ${pass}/${cases.length} 통과 · 토큰 ${tokens}`);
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
    </div>
  );
};

export default AlterEval;
