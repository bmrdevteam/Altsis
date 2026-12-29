import { normalizeFinish, normalizeUsage } from "./usage.js";

const textFromCandidate = (data) =>
  (data?.candidates?.[0]?.content?.parts || [])
    .filter((part) => !part?.thought && typeof part?.text === "string")
    .map((part) => part.text)
    .join("");

/** Gemini generateContent JSON → normalized turn. Fence mode reads tool calls from text; native mode passes functionCall parts through. */
export const fromGeminiPayload = (raw = {}) => {
  if (Array.isArray(raw.candidates)) {
    const reason = raw.candidates[0]?.finishReason;
    return {
      text: textFromCandidate(raw),
      toolCalls: [],
      usage: normalizeUsage(raw.usageMetadata),
      finish: normalizeFinish(reason, []),
    };
  }
  const toolCalls = Array.isArray(raw.toolCalls) ? raw.toolCalls : [];
  return {
    text: String(raw.text || ""),
    toolCalls,
    usage: normalizeUsage(raw.tokenUsage || raw.usage || raw.usageMetadata),
    finish: normalizeFinish(raw.finish || raw.finishReason, toolCalls),
  };
};

/**
 * Gemini 도구 방식(이음오피스 아이디어 6). 기본은 펜스(글 속 호출 + 형식 재시도).
 * ALTER_GEMINI_TOOLS=native면 함수 호출을 쓴다. 측정으로 형식 재시도·Alt를 비교한 뒤 기본을 정한다.
 * override: 측정 회차가 정한 방식(services/aiRunOverride.js tools, #2179). 있으면 환경 변수보다 앞선다.
 * 견줄 때는 시스템 프롬프트 글자 수가 아니라 회차의 Alt를 본다: 네이티브는 도구 설명을 시스템 프롬프트 밖
 * (functionDeclarations)으로 보내 그 몫도 입력 토큰이다(2026-12-19 전체 도구 기준 시스템 9,900자 + 도구 설명 JSON 약 58,600자,
 * 펜스는 도구 설명까지 시스템 프롬프트 안에서 약 27,000자).
 */
export const geminiToolMode = (env = process.env, override = "") =>
  String(override || env?.ALTER_GEMINI_TOOLS || "").trim().toLowerCase() === "native" ? "native" : "fence";

/** @param {{ complete: (req: object) => Promise<object>, native?: boolean }} deps */
export const createGeminiAdapter = ({ complete, native = false }) => ({
  id: "gemini",
  capabilities: { nativeTools: native, streaming: true, images: true },
  async generate(req) {
    const raw = await complete(native ? { ...req, geminiNativeTools: true } : req);
    return fromGeminiPayload(raw);
  },
});
