/**
 * 서버 측정(serverLiveRun.js)의 턴: POST /api/ai/alter와 같은 처리기를 서버 안에서 저장 없이 부르고,
 * 명령줄 도구(runCli.js)의 HTTP 턴과 같은 꼴 { done, error, steps, tools }로 돌려준다.
 * 처리기는 부르는 쪽(routes/alterEvalRunsHandler.js)이 넣는다(측정 코드가 routes를 모르게).
 */
import { loadRecord, spendRecord } from "../../skills/confirmationStore.js";
import { parseSse } from "./liveEval.js";
import { watchSteps } from "./stepChanges.js";

/** 턴 처리기의 응답을 모으는 가짜 응답. SSE 줄과 JSON 응답 둘 다 받는다. */
export const collectingResponse = () => {
  let body = "";
  let json = null;
  let statusCode = 200;
  const res = {
    headersSent: false,
    setHeader() {},
    flushHeaders() {
      res.headersSent = true;
    },
    write(chunk) {
      body += String(chunk);
      return true;
    },
    end() {},
    on() {},
    status(code) {
      statusCode = code;
      return res;
    },
    send(data) {
      json = data;
      res.headersSent = true;
      return res;
    },
  };
  return { res, read: () => ({ statusCode, body, json }) };
};

/** 같은 턴 처리기를 서버 안에서 부르고, runCli의 HTTP 턴과 같은 꼴로 돌려준다. */
export const inProcessTurn = (handler) => async ({ user, seasonId, message, history, context, priorWebApp, priorSources, openCardId, cancelCard = false, deps, skill = "agent" }) => {
  const { res, read } = collectingResponse();
  // skill: 문제가 정한 모드(챗봇 묶음은 chat, cases/chat.js). 챗봇은 SSE가 아니라 JSON으로 답한다(아래에서 같이 받음).
  const req = { user, body: { season: seasonId, skill, message, history, context, persist: false } };
  // 저장하지 않는 측정의 앞 턴 웹 앱. 요청 본문이 아니라 서버 안 칸이라 화면에서는 넣을 수 없다(routes/alterTurnHandler.js).
  if (priorWebApp) req._alterPriorWebApp = priorWebApp;
  if (priorSources) req._alterPriorSources = priorSources; // 앞 턴의 발표·시트·홈페이지 초안
  if (openCardId && cancelCard) {
    const card = await loadRecord(user.academyId, openCardId);
    if (card && !card.consumed) await spendRecord(user.academyId, { ...card, consumed: true, status: "cancelled" }); // 화면의 「취소」와 같은 상태
  }
  if (openCardId) req._alterOpenCardId = openCardId; // 앞 턴의 누르지 않은 확인 카드
  const watched = watchSteps();
  req._alterEvalDeps = { ...deps, onStepChange: watched.onStepChange }; // 가상 활동(worlds/index.js)과 바뀐 줄 기록. 위와 같이 서버 안에서만.
  await handler(req, res);
  const { statusCode, body, json } = read();
  const events = parseSse(body);
  let done = events.find((e) => e.event === "done")?.data || null;
  let error = events.find((e) => e.event === "error")?.data?.message || "";
  if (!done && !error) {
    if (json && statusCode < 400 && !json.code) done = json;
    else error = json?.message || `HTTP ${statusCode}`;
  }
  const steps = events.filter((e) => e.event === "step").map((e) => e.data?.message).filter(Boolean);
  const tools = events
    .filter((e) => e.event === "tool" && e.data?.status === "done" && e.data?.name)
    .map((e) => ({
      name: e.data.name,
      summary: String(e.data.summary || "").slice(0, 400),
      ...(e.data.code ? { code: String(e.data.code).slice(0, 40) } : {}),
      // 오류 도구의 까닭(모델이 받은 요약). 화면 문구(summary)는 쓰기 도구면 「하지 않음」뿐이라 고칠 단서가 없다.
      ...(e.data.code && e.data.why ? { why: String(e.data.why).slice(0, 300) } : {}),
    }));
  // 실행부터 막힌 도구 호출(이름만). 요약에 「어느 도구가 왜 막혔는지」를 답 원문 없이 남긴다.
  const toolErrors = events.filter((e) => e.event === "tool" && e.data?.status === "error" && e.data?.name).map((e) => e.data.name);
  return { done, error, steps, tools, toolErrors, changed: watched.rows };
};

