/**
 * Alter 측정 화면(관리자 개발 화면). 서버의 문제 목록을 지금 로그인한 계정으로 차례로 보내고 답을 글로 보여 준다.
 * 대화는 저장하지 않고(persist: false) 확인 카드는 누르지 않으므로 아무것도 바뀌지 않는다.
 * 주소 끝에 ?run=1 을 붙이면 바로 시작하고, &set=baseline 으로 묶음을, &only=id1,id2 로 일부만 고른다.
 * 채점은 서버 /alter/eval/score(qualityScore.checkCase) 하나가 한다.
 */
import { useAuth } from "contexts/authContext";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import RoutingEval from "./RoutingEval";

type EvalCase = {
  id: string;
  family?: string;
  message?: string;
  turns?: string[];
  check?: string;
  pageType?: string;
  history?: { role: string; content: string }[];
  context?: Record<string, unknown>;
};
type Done = {
  message?: string;
  text?: string;
  ask?: { question?: string; options?: { label?: string }[] };
  draft?: { kind?: string; title?: string; content?: string };
  confirmation?: { skillId?: string; skill?: string; summary?: string; steps?: { n: number; purpose: string }[] };
  tokenUsage?: { total?: number; totalTokens?: number };
  toolSteps?: number;
  toolNames?: string[];
  model?: string;
  stop?: { rule?: string; tool?: string; count?: number };
  cost?: CostRow[];
};
/** 모델 호출 한 번의 단계·입력·출력 토큰(서버 agent/turnCost.js). 비용이 어디서 나는지 나눠 본다. */
type CostRow = { stage: string; in: number; out: number; tools?: number };
type ToolEvent = { name?: string; status?: string; summary?: string; code?: string; why?: string; message?: string; detail?: string[] };
type Turn = {
  message: string;
  answer: string;
  card?: { skill?: string; summary?: string; steps?: string[] };
  ask?: string;
  draft?: { kind?: string; title?: string; content?: string };
  tools: { name: string; summary: string }[];
  /** 고리가 답을 다시 쓰게 한 까닭(빠진 사실·수 맞추기 등). 다시 쓰기 한 번이 비용을 1.5 Alt쯤 올린다. */
  steps?: string[];
  model?: string;
  cost?: CostRow[];
  alt: number;
  sec: number;
  error?: string;
};
/** 채점은 서버(/alter/eval/score, qualityScore.checkCase) 하나가 한다. 명령줄 도구와 같은 채점기다. */
type Scored = { id: string; family?: string; domain?: string; pass: boolean; reasons: string[]; alt: number; toolSteps: number; outcomes: string[]; packet?: string };
type Summary = {
  cases: number;
  passRate: number;
  alt: number;
  toolSteps: number;
  byFamily?: Record<string, { label: string; cases: number; passed: number }>;
  byDomain?: Record<string, { label: string; cases: number; passed: number }>;
};

const TOKENS_PER_ALT = 10000;
const altOf = (tokens: number) => Math.round((tokens / TOKENS_PER_ALT) * 100) / 100;
const api = () => `${process.env.REACT_APP_SERVER_URL}/api/ai`;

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
    .filter(Boolean) as { event: string; data: (Done & ToolEvent) | null }[];

/** 되묻는 카드 한 줄: 질문 [보기 / 보기]. */
const askLine = (ask: { question?: string; options?: { label?: string }[] }) => {
  const labels = (ask.options || []).map((o) => String(o?.label || "").trim()).filter(Boolean);
  return labels.length ? `${ask.question} [${labels.join(" / ")}]` : String(ask.question || "");
};
const clip = (s: string, n: number) => {
  const flat = String(s || "").replace(/\s+/g, " ").trim();
  return flat.length > n ? `${flat.slice(0, n)}…` : flat;
};

const AlterEval = () => {
  const { currentSeason } = useAuth();
  const [params] = useSearchParams();
  const [log, setLog] = useState<string[]>([]);
  const [record, setRecord] = useState("");
  const [status, setStatus] = useState("대기");
  const started = useRef(false);

  const run = async () => {
    const seasonId = currentSeason?._id;
    if (started.current || !seasonId) return;
    started.current = true;
    setLog([]);
    setRecord("");
    const write = (line: string) => setLog((prev) => [...prev, line]);
    const set = params.get("set") || "haetsal";
    const only = (params.get("only") || "").split(",").filter(Boolean);
    const res = await fetch(`${api()}/alter/eval/cases?set=${encodeURIComponent(set)}`, { credentials: "include" });
    if (!res.ok) {
      setStatus(`문제 목록을 못 읽음(HTTP ${res.status})`);
      started.current = false;
      return;
    }
    const cases: EvalCase[] = ((await res.json()).cases || []).filter((c: EvalCase) => !only.length || only.includes(c.id));
    const ranAt = new Date().toISOString();
    const runs: { id: string; done: Done | null; error: string; tokens: number; toolSteps: number; stop: string; now: string }[] = [];
    const turnsById: Record<string, Turn[]> = {};
    for (let i = 0; i < cases.length; i += 1) {
      const c = cases[i];
      setStatus(`진행 ${i + 1}/${cases.length}: ${c.id}`);
      const history = [...(c.history || [])];
      const turns: Turn[] = [];
      let done: Done | null = null;
      let error = "";
      const sum = { tokens: 0, toolSteps: 0, stop: "" };
      for (const message of c.turns || [c.message || ""]) {
        done = null;
        error = "";
        const t0 = Date.now();
        let tools: { name: string; summary: string }[] = [];
        let steps: string[] = [];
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
          error = (events.find((e) => e.event === "error")?.data as { message?: string } | null)?.message || "";
          if (!done && !error) {
            try {
              done = JSON.parse(raw);
            } catch {
              error = `HTTP ${r.status}`;
            }
          }
          // 도구가 돌려준 요약. 판정 세션이 답의 숫자를 도구 결과와 대조한다.
          tools = events
            .filter((e) => e.event === "tool" && e.data?.status === "done" && e.data?.name)
            .map((e) => ({ name: String(e.data?.name), summary: clip(String(e.data?.summary || "") + (e.data?.code ? ` [${e.data.code}]` : "") + (e.data?.why ? ` ${e.data.why}` : ""), 700) }));
          steps = events
            .filter((e) => e.event === "step" && e.data?.message && e.data.message !== "요청을 확인하는 중...")
            .map((e) => clip([e.data?.message, ...(e.data?.detail || [])].join(" | "), 400));
        } catch (err) {
          error = (err as Error)?.message || String(err);
        }
        const answer = String(done?.message ?? done?.text ?? "");
        const used = Number(done?.tokenUsage?.total || done?.tokenUsage?.totalTokens || 0) || 0;
        sum.tokens += used;
        sum.toolSteps += Number(done?.toolSteps) || 0;
        if (done?.stop?.rule) sum.stop = done.stop.rule;
        const confirmation = done?.confirmation;
        turns.push({
          message,
          answer: clip(answer, 2000),
          ...(confirmation
            ? {
                card: {
                  skill: confirmation.skillId || confirmation.skill,
                  summary: clip(confirmation.summary || "", 800),
                  steps: (confirmation.steps || []).map((s) => `${s.n}. ${s.purpose}`),
                },
              }
            : {}),
          // 되묻는 카드의 보기도 남긴다. 질문만 남기면 가린 비교에서 보기를 냈는지 알 수 없다(9회차 채점).
          ...(done?.ask?.question ? { ask: clip(askLine(done.ask), 400) } : {}),
          ...(done?.draft?.kind
            ? { draft: { kind: done.draft.kind, title: done.draft.title, content: clip(done.draft.content || "", 2000) } }
            : {}),
          tools,
          ...(steps.length ? { steps } : {}),
          ...(done?.model ? { model: done.model } : {}),
          ...(done?.cost?.length ? { cost: done.cost } : {}),
          alt: altOf(used),
          sec: Math.round((Date.now() - t0) / 1000),
          ...(error ? { error } : {}),
        });
        history.push({ role: "user", content: message }, { role: "assistant", content: answer || confirmation?.summary || "" });
        if (error) break;
      }
      turnsById[c.id] = turns;
      runs.push({ id: c.id, done, error, ...sum, now: ranAt });
      write(`${c.id} 끝 (${altOf(sum.tokens)} Alt · 단계 ${sum.toolSteps})`);
    }

    setStatus("채점 중");
    const scoredRes = await fetch(`${api()}/alter/eval/score`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ set, runs }),
    });
    if (!scoredRes.ok) {
      setStatus(`채점 실패(HTTP ${scoredRes.status})`);
      started.current = false;
      return;
    }
    const { results, summary } = (await scoredRes.json()) as { results: Scored[]; summary: Summary };
    const lines = results.map((r) => `[${r.id}] ${r.pass ? "✓" : `✗ ${r.reasons.join(", ")}`} (${r.alt} Alt · 단계 ${r.toolSteps})`);
    const groups = (g?: Record<string, { label: string; cases: number; passed: number }>) =>
      Object.values(g || {})
        .map((v) => `${v.label} ${v.passed}/${v.cases}`)
        .join(" · ");
    const passed = results.filter((r) => r.pass).length;
    setLog([
      `합계: ${passed}/${results.length} 통과 (${summary.passRate}%) · ${summary.alt} Alt · 도구 단계 ${summary.toolSteps}`,
      `문제군: ${groups(summary.byFamily)}`,
      `영역: ${groups(summary.byDomain)}`,
      ...lines,
    ]);
    const models = Array.from(new Set(Object.values(turnsById).flatMap((t) => t.map((x) => x.model || "")).filter(Boolean)));
    // 측정 기록(저장소 eval/live/results/에 남길 모양). 문제별 기계 검사와 턴 내용을 함께 싣는다.
    // 채점 묶음(packet)은 요청·기준을 턴 내용과 겹쳐 적어 기록을 두 배로 키웠다(기준선 6회차 약 10만 자를 화면에서 옮기다 앞 절반을 잃음).
    // 기준은 문제 파일(eval/live/cases)에 있으니 기록에서는 빼고, 들여쓰기도 하지 않는다.
    setRecord(
      JSON.stringify({
        set,
        ranAt,
        models,
        summary,
        results: results.map(({ packet: _packet, ...r }) => ({ ...r, turns: turnsById[r.id] || [] })),
      })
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
      {record ? (
        <pre aria-label="측정 기록 JSON" style={{ whiteSpace: "pre-wrap", fontSize: 11 }}>
          {record}
        </pre>
      ) : null}
      <RoutingEval />
    </div>
  );
};

export default AlterEval;
