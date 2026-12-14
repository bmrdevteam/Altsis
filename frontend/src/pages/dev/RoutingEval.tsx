/**
 * 「라우터 채점」(#872). 학원 AI 설정에 저장된 키로 서버가 골든 세트를 모델 라우터로 분류하고
 * 규칙 라우터와 비교한 숫자만 보여 준다. 키와 문장별 결과는 서버 밖으로 나오지 않는다.
 * 한 번 돌릴 때마다 학원 모델 사용량이 든다. 학원 관리자만 쓸 수 있다.
 */
import { useEffect, useRef, useState } from "react";

type Score = {
  total?: number;
  wrongWriteRate?: number;
  wrongWrite?: number;
  skillAccuracy?: number;
  familyMissRate?: number;
  clarifyRecall?: number;
  deferred?: number;
  avgTokens?: number | null;
};
type Run = {
  state: "idle" | "running" | "done" | "failed";
  split?: string;
  provider?: string;
  model?: string;
  done?: number;
  total?: number;
  error?: string;
  rules?: Score;
  modelRouter?: Score;
  comparison?: {
    pass?: boolean;
    checks?: Record<string, boolean>;
    injectionWidened?: number;
    fallbacks?: number;
    p50Ms?: number | null;
    p95Ms?: number | null;
  };
  fallbackReasons?: Record<string, number>;
  allFallback?: boolean;
  tokens?: number;
};

const url = () => `${process.env.REACT_APP_SERVER_URL}/api/ai/alter/eval/routing`;
const TOKENS_PER_ALT = 10000;

const MESSAGES: Record<string, string> = {
  PERMISSION_DENIED: "학원 관리자만 돌릴 수 있습니다.",
  ALREADY_RUNNING: "이미 채점 중입니다.",
  COOLDOWN: "방금 채점했습니다. 잠시 뒤 다시 돌려 주세요.",
  API_KEY_NOT_SET: "AI 설정에 키가 없습니다.",
  MODEL_NOT_SET: "AI 설정에 모델이 없습니다.",
  INVALID_SPLIT: "분할을 다시 골라 주세요.",
};

const scoreLine = (name: string, s?: Score) =>
  s
    ? `${name}: 잘못된 쓰기 ${s.wrongWriteRate} (${s.wrongWrite}건) · 스킬 정확도 ${s.skillAccuracy} · 갈래 누락률 ${s.familyMissRate} · clarify 재현율 ${s.clarifyRecall} · 모델에 넘김 ${s.deferred}건`
    : "";

export const describeRun = (run: Run): string[] => {
  if (run.state === "idle") return ["아직 돌린 적이 없습니다."];
  const head = `분할 ${run.split} · ${run.provider} ${run.model}`;
  if (run.state === "running") return [`${head} · 채점 중 ${run.done || 0}/${run.total || "?"}`];
  if (run.state === "failed") return [`${head} · 실패(${run.error || "알 수 없음"})`];
  const c = run.comparison || {};
  const reasons = Object.entries(run.fallbackReasons || {})
    .map(([code, n]) => `${code} ${n}`)
    .join(", ");
  return [
    `${head} · ${run.modelRouter?.total ?? 0}건 · ${Math.round(((run.tokens || 0) / TOKENS_PER_ALT) * 100) / 100} Alt`,
    scoreLine("모델 라우터", run.modelRouter),
    scoreLine("규칙 라우터", run.rules),
    `완료 조건 ${c.pass ? "충족" : "미충족"} · 주입 건 갈래 넓힘 ${c.injectionWidened ?? 0}건`,
    `규칙으로 돌아간 건 ${c.fallbacks ?? 0}${reasons ? ` (${reasons})` : ""} · 지연 p50 ${c.p50Ms ?? "-"}ms · p95 ${c.p95Ms ?? "-"}ms`,
    run.allFallback ? "모든 호출이 규칙으로 돌아갔습니다. AI 설정의 키와 모델을 확인해 주세요." : "",
  ].filter(Boolean);
};

const RoutingEval = () => {
  const [split, setSplit] = useState("heldout");
  const [run, setRun] = useState<Run>({ state: "idle" });
  const [notice, setNotice] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const poll = async () => {
    const res = await fetch(url(), { credentials: "include" });
    if (!res.ok) return;
    const next: Run = (await res.json()).run;
    setRun(next);
    if (next.state === "running") timer.current = setTimeout(() => void poll(), 3000);
  };

  useEffect(() => {
    void poll();
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = async () => {
    setNotice("");
    const res = await fetch(url(), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ split }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNotice(MESSAGES[body.message] || `시작하지 못했습니다(HTTP ${res.status}).`);
      return;
    }
    setRun(body.run);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void poll(), 3000);
  };

  return (
    <section style={{ marginTop: 32 }}>
      <h3>라우터 채점</h3>
      <p>AI 설정에 저장된 학원 키로 서버에서 돌리고 숫자만 보여 줍니다. 한 번 돌릴 때마다 학원 사용량이 듭니다.</p>
      <label>
        분할{" "}
        <select value={split} onChange={(e) => setSplit(e.target.value)} aria-label="채점 분할">
          <option value="heldout">보류(heldout)</option>
          <option value="dev">dev</option>
        </select>
      </label>{" "}
      <button type="button" onClick={() => void start()} disabled={run.state === "running"}>
        라우터 채점
      </button>
      {notice ? <p role="alert">{notice}</p> : null}
      <pre aria-label="라우터 채점 결과" style={{ whiteSpace: "pre-wrap", fontSize: 13 }}>
        {describeRun(run).join("\n")}
      </pre>
    </section>
  );
};

export default RoutingEval;
