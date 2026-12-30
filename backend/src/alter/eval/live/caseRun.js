/**
 * 측정 문제 하나 돌리기. 명령줄 도구(runCli.js, HTTP로 부름)와 서버 측정(serverLiveRun.js, 같은 턴 처리기를
 * 서버 안에서 부름)이 같은 순서로 돌리고 같은 채점기(qualityScore.checkCase)로 채점하게 한 곳에 둔다.
 *
 * turnOnce(message, history, testCase, state) → { done, error, steps, tools, ms }
 * state.priorWebApp: 앞 턴에 만든 웹 앱. 실제 대화에서는 서버가 대화에서 읽고(routes/alterTurnHandler carriedWebApp),
 * 저장하지 않는 측정은 앞 턴 초안을 서버 안에서 넘긴다(inProcessTurn).
 * 여러 턴 문제(turns)는 앞 턴의 실제 답을 다음 턴 기록(history)으로 넘긴다. 초안이 있으면 화면처럼 머리 줄과 본문을
 * 붙인다(historyLine.js). 오류가 난 턴에서 멈춘다.
 */
import { checkCase, draftTextOf, filedIn, judgePacket } from "./qualityScore.js";
import { assistantHistory } from "./historyLine.js";
import { sourcesIn } from "../../core/priorSources.js";
import { webAppFromDraft } from "../../core/webApp.js";
import { planStepTools } from "../../agent/agentPlan.js";

/** 턴 비용 줄(agent/turnCost.js)에서 제공자 캐시가 읽은 입력 토큰 합. */
export const cachedTokensOf = (done) =>
  Array.isArray(done?.cost) ? done.cost.reduce((sum, row) => sum + (Number(row?.cached) || 0), 0) : 0;

/** 턴 비용 줄에서 숫자만(단계 이름·입력·출력·캐시). 단계별로 어디에 토큰이 드는지 측정 요약이 묶는다. */
export const costRowsOf = (done) =>
  (Array.isArray(done?.cost) ? done.cost : []).map((row) => ({
    stage: String(row?.stage || "agent").slice(0, 40),
    in: Number(row?.in) || 0,
    out: Number(row?.out) || 0,
    cached: Number(row?.cached) || 0,
    ...(Array.isArray(row?.names) ? { names: row.names.slice(0, 80).map((name) => String(name).slice(0, 60)) } : {}),
    ...(row?.chars ? { chars: { sys: Number(row.chars.sys) || 0, tools: Number(row.chars.tools) || 0, msgs: Number(row.chars.msgs) || 0 } } : {}),
  }));

/** 한 턴의 기록. 답·카드·되묻기·초안과 측정에 쓰는 숫자만 남긴다. */
export const turnRecord = (message, last) => {
  const done = last.done || null;
  const c = done?.confirmation;
  return {
    message,
    answer: String(done?.message ?? done?.text ?? ""),
    steps: last.steps || [],
    tools: last.tools || [],
    ...(last.toolErrors?.length ? { toolErrors: last.toolErrors } : {}),
    confirmation: c
      ? { skill: c.skillId || c.skill, summary: c.summary, details: c.details, steps: c.steps }
      : undefined,
    ask: done?.ask?.question,
    draft: done?.draft
      ? { kind: done.draft.kind, docType: done.draft.docType || "", version: Number(done.draft.version) || 1, title: done.draft.title, content: (done.draft.content && !done.draft.earlier?.length ? String(done.draft.content) : draftTextOf(done.draft)).slice(0, 12000), ...(done.draft.kind === "document" && done.draft.look ? { look: done.draft.look, doc: done.draft.doc } : {}), ...(done.draft.dressed ? { dressed: String(done.draft.dressed).slice(0, 40000) } : {}) }
      : undefined,
    model: done?.model || undefined,
    tokens: Number(done?.tokenUsage?.total || done?.tokenUsage?.totalTokens || 0) || 0,
    cached: cachedTokensOf(done),
    cost: costRowsOf(done),
    toolSteps: Number(done?.toolSteps) || 0,
    stop: done?.stop?.rule || undefined,
    // 턴 살핌(alter/core/turnProbe.js): 앞 문서·도구·끊김·초안 출처. 숫자와 꼬리표만.
    ...(done?.probe ? { probe: done.probe } : {}),
    // 계획 카드 턴: 계획한 단계의 도구 이름(agent/agentPlan.js). 사용자 말은 싣지 않는다.
    ...(planStepTools(done?.ask) ? { plan: planStepTools(done.ask) } : {}),
    ...(done?.planMiss ? { planMiss: String(done.planMiss).slice(0, 1500) } : {}),
    ...(last.changed?.length ? { changed: last.changed } : {}), // 코드가 모델의 글을 바꾼 줄(stepChanges.js)
    ms: last.ms,
    error: last.error || undefined,
  };
};

/** 계획 카드 답이면 누를 보기 이름(「진행」), 아니면 "". */
export const planCardGo = (done) =>
  String(done?.ask?.id || "").startsWith("plan-") && done.ask.options?.length === 1 ? String(done.ask.options[0].label || "") : "";

/** 문제 하나를 끝까지 돌리고 채점한다. now는 날짜 검사 기준 시각(없으면 지금). */
export const runEvalCase = async (testCase, turnOnce, { now } = {}) => {
  const messages = testCase.turns || [testCase.message];
  const history = [...(testCase.history || [])];
  const state = { priorWebApp: null, priorSources: {}, openCardId: "" };
  const turns = [];
  let last = { done: null, error: "" };
  const step = async (message) => {
    last = await turnOnce(message, history, testCase, state);
    state.priorWebApp = webAppFromDraft(last.done?.draft) || state.priorWebApp;
    state.priorSources = { ...state.priorSources, ...sourcesIn(last.done?.draft) };
    state.openCardId = last.done?.confirmation?.id || state.openCardId;
    turns.push(turnRecord(message, last));
    history.push({ role: "user", content: message }, { role: "assistant", content: assistantHistory(last.done) });
  };
  for (const message of messages) {
    await step(message);
    // 계획 카드(agent/agentPlan.js)는 사용자가 「진행」을 누르는 것처럼 한 번 이어 간다. 채점은 실행 결과로, 비용은 둘의 합으로 센다.
    if (!last.error && planCardGo(last.done)) await step(planCardGo(last.done));
    if (last.error) break;
  }
  const run = {
    tokens: turns.reduce((sum, t) => sum + (t.tokens || 0), 0),
    toolSteps: turns.reduce((sum, t) => sum + (t.toolSteps || 0), 0),
    stop: turns.map((t) => t.stop).filter(Boolean).pop() || "",
    drafts: turns.filter((turn) => turn?.draft || filedIn(turn)).length,
    first: [turns[0]?.answer, turns[0]?.draft?.content].filter(Boolean).join("\n"),
    ...(now ? { now } : {}),
  };
  const score = checkCase(testCase, { done: last.done, error: last.error, ...run });
  const packet = judgePacket(testCase, { done: last.done, error: last.error, tools: score.tools });
  const cached = turns.reduce((sum, t) => sum + (t.cached || 0), 0);
  return { ...score, cached, from: testCase.from, check: testCase.check, ...(testCase.probe ? { probe: true } : {}), turns, packet };
};
