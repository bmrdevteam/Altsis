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
 */
export const geminiToolMode = (env = process.env) =>
  String(env?.ALTER_GEMINI_TOOLS || "").trim().toLowerCase() === "native" ? "native" : "fence";

/** @param {{ complete: (req: object) => Promise<object>, native?: boolean }} deps */
export const createGeminiAdapter = ({ complete, native = false }) => ({
  id: "gemini",
  capabilities: { nativeTools: native, streaming: true, images: true },
  async generate(req) {
    const raw = await complete(native ? { ...req, geminiNativeTools: true } : req);
    return fromGeminiPayload(raw);
  },
});
