/**
 * Anthropic 프롬프트 캐시 지정(#2179 측정 뒤 12-19). Anthropic은 OpenAI·Gemini와 달리 요청에 cache_control을 적어야만
 * 앞부분을 캐시에서 읽는다. 지정이 없어 하이쿠 회차의 캐시 읽기가 0이었다.
 *
 * - 맨 위 cache_control: 대화 끝으로 따라 움직이는 자동 캐시. 한 턴 안의 다음 모델 호출(도구 결과를 붙여 다시 부름)이
 *   앞 호출까지의 입력을 캐시에서 읽는다.
 * - 마지막 도구 정의에 명시 지정: 도구 정의(가장 큰 고정 부분)는 맨 앞에 그려지므로, 같은 도구 묶음의 다음 턴도 읽는다.
 * 캐시 읽기는 입력 값의 약 0.1배, 쓰기는 1.25배(5분). 너무 짧은 앞부분은 조용히 캐시되지 않는다.
 */

const EPHEMERAL = Object.freeze({ type: "ephemeral" });

/** @param {object} body anthropicBuildBody가 지은 요청 본문 */
export const withAnthropicCache = (body) => {
  if (!body || typeof body !== "object") return body;
  const tools = Array.isArray(body.tools) && body.tools.length
    ? body.tools.map((tool, i, all) => (i === all.length - 1 ? { ...tool, cache_control: EPHEMERAL } : tool))
    : body.tools;
  return { ...body, ...(tools ? { tools } : {}), cache_control: EPHEMERAL };
};
