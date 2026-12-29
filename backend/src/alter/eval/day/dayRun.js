/**
 * 하루 평가 실행. 시나리오의 턴을 차례로 /api/ai/alter에 보내고, 앞 턴의 답을 다음 턴의 history로 넘긴다.
 * fetchFn은 로그인 쿠키를 붙여 주는 fetch다(scripts/runDayEval.js). 대화는 남기지 않고(persist: false),
 * 확인 카드는 만들어져도 누르지 않는다.
 */

import { parseSse } from "../live/liveEval.js";
import { dayJudgePacket, scoreScenario, summarizeDay } from "./dayScore.js";

/** 다음 턴에 넘길 Alter의 말. 초안은 화면이 대화에 남기는 꼴과 같게 제목·본문을 붙인다. */
export const assistantTurnText = (done) => {
  if (!done) return "";
  const parts = [String(done.message ?? done.text ?? "")];
  if (done.draft?.content)
    parts.push(
      `[작성한 문서「${done.draft.title || "초안"}」]\n${done.draft.content}`,
    );
  if (done.confirmation?.summary)
    parts.push(`[확인 요청] ${done.confirmation.summary}`);
  if (done.ask?.question) parts.push(`[질문] ${done.ask.question}`);
  return parts.filter((p) => p.trim()).join("\n\n");
};

/** SSE 본문에서 done·부른 도구·오류를 꺼낸다. */
export const readTurn = (raw, status = 200) => {
  const events = parseSse(raw);
  const tools = [];
  for (const e of events) {
    const name = e.event === "tool" ? e.data?.name : null;
    if (name && !tools.includes(name)) tools.push(name);
  }
  let done = events.find((e) => e.event === "done")?.data || null;
  let error = "";
  if (!done) {
    const errEvent = events.find((e) => e.event === "error")?.data;
    if (errEvent) error = errEvent.message || "error";
    else {
      try {
        done = JSON.parse(raw);
      } catch {
        error = `HTTP ${status}`;
      }
    }
  }
  return { done, tools, error };
};

/**
 * 시나리오 하나를 끝까지(또는 오류까지) 돌린다.
 * @returns {Promise<Array<{ done: object|null, tools: string[], error: string, now: number }>>}
 */
export const runScenarioTurns = async (
  scenario,
  { fetchFn, seasonId, base = "/api", pageType = "calendar" },
) => {
  const runs = [];
  const history = [];
  for (const turn of scenario.turns) {
    const now = Date.now();
    let run;
    try {
      const res = await fetchFn(`${base}/ai/alter`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          season: seasonId,
          skill: "agent",
          message: turn.message,
          history: [...history],
          context: { pageType },
          persist: false,
        }),
      });
      run = { ...readTurn(await res.text(), res.status), now };
    } catch (err) {
      run = { done: null, tools: [], error: err?.message || String(err), now };
    }
    runs.push(run);
    if (run.error || !run.done) break;
    history.push(
      { role: "user", content: turn.message },
      { role: "assistant", content: assistantTurnText(run.done) },
    );
  }
  return runs;
};

/** 모든 시나리오를 돌리고 채점한다. 판정 묶음은 사람·판정 모델이 품질을 매길 때 쓴다. */
export const runDayEval = async (scenarios, opts) => {
  const results = [];
  const packets = [];
  for (const scenario of scenarios) {
    const runs = await runScenarioTurns(scenario, opts);
    results.push({
      ...scoreScenario(scenario, runs),
      answers: runs.map((r) => assistantTurnText(r.done) || r.error),
    });
    packets.push(dayJudgePacket(scenario, runs));
    opts.onScenario?.(results[results.length - 1]);
  }
  return { summary: summarizeDay(results), results, packets };
};
