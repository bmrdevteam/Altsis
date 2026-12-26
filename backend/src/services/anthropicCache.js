/**
 * Anthropic 프롬프트 캐시 지정(#2179 측정 뒤 12-19). Anthropic은 OpenAI·Gemini와 달리 요청에 cache_control을 적어야만
 * 앞부분을 캐시에서 읽는다. 지정이 없어 하이쿠 회차의 캐시 읽기가 0이었다.
 *
 * - 맨 위 cache_control: 대화 끝으로 따라 움직이는 자동 캐시. 한 턴 안의 다음 모델 호출(도구 결과를 붙여 다시 부름)이
 *   앞 호출까지의 입력을 캐시에서 읽는다.
 * - 마지막 도구 정의에 명시 지정: 도구 정의(가장 큰 고정 부분)는 맨 앞에 그려지므로, 같은 도구 묶음의 다음 턴도 읽는다.
 * - 늘 싣는 도구의 끝(everyTurn, alter/agent/turnTools.js): 갈래 도구만 다른 턴도 앞쪽 도구를 읽는다.
 * - 시스템 프롬프트는 「지금: 시각」 앞에서 나눈다: 앞은 도구 묶음이 같으면 늘 같고, 뒤(시각·달력·이번 요청 안내·기억)는 턴마다
 *   다르다. 한 덩어리일 때는 시각 때문에 규칙까지 턴마다 새로 읽었다(2026-12-26 측정: 첫 호출 입력의 26%만 캐시에서 읽음).
 * 지정은 요청당 4곳까지다. 캐시 읽기는 입력 값의 약 0.1배, 쓰기는 1.25배(5분). 너무 짧은 앞부분은 조용히 캐시되지 않는다.
 */

const EPHEMERAL = Object.freeze({ type: "ephemeral" });

/** 시스템 프롬프트에서 턴마다 달라지는 몫이 시작하는 줄(services/alterAgentProtocol.js buildAgentSystemPrompt). */
export const VOLATILE_START = "\n\n지금: ";

const splitSystem = (system) => {
  const at = typeof system === "string" ? system.indexOf(VOLATILE_START) : -1;
  if (at <= 0) return null;
  return [
    { type: "text", text: system.slice(0, at), cache_control: EPHEMERAL },
    { type: "text", text: system.slice(at) },
  ];
};

/**
 * @param {object} body anthropicBuildBody가 지은 요청 본문
 * @param {object[]} [asked] 요청의 도구(everyTurn 표시를 본다). 본문 도구와 차례가 같다.
 */
export const withAnthropicCache = (body, asked = []) => {
  if (!body || typeof body !== "object") return body;
  const shared = (asked || []).map((tool) => tool?.everyTurn === true).lastIndexOf(true);
  const tools = Array.isArray(body.tools) && body.tools.length
    ? body.tools.map((tool, i, all) => (i === all.length - 1 || i === shared ? { ...tool, cache_control: EPHEMERAL } : tool))
    : body.tools;
  const system = splitSystem(body.system);
  return { ...body, ...(tools ? { tools } : {}), ...(system ? { system } : {}), cache_control: EPHEMERAL };
};
