/**
 * OpenAI Responses API(/v1/responses)로 도구가 있는 한 번의 생성을 한다.
 *
 * 왜 따로 두나: gpt-5.6·gpt-6 계열은 Chat Completions에 함수 도구와 reasoning_effort(none 밖)를 같이 보내면 400
 * "Function tools with reasoning_effort are not supported … in /v1/chat/completions"를 낸다. 그 길(aiProvider.js)은 "none"으로
 * 다시 보내므로 도구를 쓰는 걸음이 늘 추론 없이 돌았다. 추론하면서 도구를 고르게 하려면 이 길이어야 한다.
 *
 * 운영 강도는 low다(2026-12-18 기준 세트 61문제, 여섯 강도): low가 통과 59로 가장 많고 111.5 Alt·평균 4.2초로 가장 싸고 빨랐다
 * (none 58·120.7 Alt·5.6초, medium 56, high 56·9초, xhigh 56, max 55·11.2초). ALTER_OPENAI_TOOL_EFFORT로 바꾸고, none이면 예전 길이다.
 *
 * 중립 메시지 모양은 aiProvider.js와 같다: { role, content, toolCalls?, toolCallId? }.
 * store:false라 응답이 서버에 남지 않는다. 한 턴 안에서 생각이 끊기지 않게 잠긴 추론 항목(encrypted_content)을 첫 도구 호출의
 * signature(Gemini thoughtSignature와 같은 칸)에 실어 다음 걸음에 돌려준다. 같은 모델이 만든 것만 돌려준다.
 */
import { REASONING_EFFORTS, aiRunOverride } from "./aiRunOverride.js";

export const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";

/** Chat Completions가 도구와 추론을 함께 받지 않는 모델. */
const NEEDS_RESPONSES_RE = /^gpt-(5\.[6-9]|[6-9])/i;
const DEFAULT_TOOL_EFFORT = "low";
/** 이 서버에서 Responses가 거절한 모델. 다시 보내지 않고 Chat Completions로 간다. */
const refused = new Set();
export const resetOpenaiResponsesRefusals = () => refused.clear();

const operatingEffort = (env = process.env) => {
  const value = String(env.ALTER_OPENAI_TOOL_EFFORT || "").trim().toLowerCase();
  return REASONING_EFFORTS.includes(value) ? value : DEFAULT_TOOL_EFFORT;
};

/** 이 호출을 Responses로 보낼 때의 추론 강도. Chat Completions로 갈 호출이면 "". 측정이 정한 강도가 먼저다. */
export const openaiResponsesEffort = (model, tools) => {
  if (!Array.isArray(tools) || !tools.length) return "";
  const measured = aiRunOverride()?.effort;
  const effort = measured || (NEEDS_RESPONSES_RE.test(String(model || "")) && !/chat/i.test(model) && !refused.has(model) ? operatingEffort() : "");
  return effort === "none" ? "" : effort;
};

const textOf = (content) => {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return String(content ?? "");
  return content
    .filter((p) => p?.type === "text")
    .map((p) => String(p.text || ""))
    .join("");
};

/** 사용자 내용: 글은 input_text, 그림은 input_image(data URL). 글만 있으면 문자열로 둔다. */
const userContent = (content) => {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return String(content ?? "");
  const parts = content
    .map((p) => {
      if (p?.type === "text") return { type: "input_text", text: String(p.text || "") };
      if (p?.type === "image" && p?.data) {
        return { type: "input_image", image_url: `data:${p.mimeType || "image/jpeg"};base64,${p.data}` };
      }
      return null;
    })
    .filter(Boolean);
  return parts.every((p) => p.type === "input_text") ? parts.map((p) => p.text).join("") : parts;
};

const argumentsText = (args) => (typeof args === "string" ? args : JSON.stringify(args || {}));

/** 잠긴 추론 항목을 도구 호출의 signature 글로(만든 모델과 함께). 없으면 "". */
const packReasoning = (model, output) => {
  const items = output
    .filter((item) => item?.type === "reasoning" && item.encrypted_content)
    .map(({ id, summary, encrypted_content }) => ({ type: "reasoning", id, summary: summary || [], encrypted_content }));
  return items.length ? JSON.stringify({ model, items }) : "";
};
const unpackReasoning = (model, signature) => {
  if (!signature) return [];
  try {
    const kept = JSON.parse(signature);
    return kept?.model === model && Array.isArray(kept.items) ? kept.items : [];
  } catch (_) {
    return [];
  }
};

/** 중립 메시지 하나 → Responses 입력 항목들(도구 호출은 항목이 여럿). */
const toResponsesItems = (message, model) => {
  if (message?.role === "tool") {
    return [{ type: "function_call_output", call_id: String(message.toolCallId || ""), output: String(message.content ?? "") }];
  }
  if (message?.role === "assistant") {
    const calls = Array.isArray(message.toolCalls) ? message.toolCalls : [];
    const items = calls.flatMap((call) => unpackReasoning(model, call.signature));
    const text = textOf(message.content);
    if (text) items.push({ role: "assistant", content: text });
    for (const call of calls) {
      items.push({
        type: "function_call",
        call_id: String(call.id || ""),
        name: String(call.name || ""),
        arguments: argumentsText(call.arguments),
      });
    }
    return items;
  }
  return [{ role: message?.role === "system" ? "developer" : "user", content: userContent(message?.content) }];
};

export const toResponsesTools = (tools) =>
  (tools || []).map((tool) => ({
    type: "function",
    name: tool.name,
    description: tool.description || "",
    parameters: tool.parameters || { type: "object", properties: {} },
    strict: false,
  }));

/**
 * @param {{ model: string, systemInstruction?: string, messages?: object[], maxTokens?: number,
 *   tools: object[], toolChoice?: string, effort: string, maxOutputTokens?: number }} args
 */
export const openaiResponsesBody = ({ model, systemInstruction, messages, tools, toolChoice, effort, maxOutputTokens }) => {
  const body = {
    model,
    input: (messages || []).flatMap((message) => toResponsesItems(message, model)),
    tools: toResponsesTools(tools),
    tool_choice: toolChoice === "none" ? "none" : "auto",
    reasoning: { effort },
    store: false,
    include: ["reasoning.encrypted_content"],
  };
  if (systemInstruction) body.instructions = systemInstruction;
  if (typeof maxOutputTokens === "number") body.max_output_tokens = maxOutputTokens;
  return body;
};

/** Responses usage → 공통 모양(aiProviderUsage.js와 같은 칸). */
export const responsesUsage = (usage) => {
  if (!usage) return null;
  const cached = Number(usage.input_tokens_details?.cached_tokens) || 0;
  const written = Number(usage.input_tokens_details?.cache_write_tokens) || 0;
  return {
    promptTokens: usage.input_tokens || 0,
    candidatesTokens: usage.output_tokens || 0,
    thoughtsTokens: usage.output_tokens_details?.reasoning_tokens || 0,
    totalTokens: usage.total_tokens || (usage.input_tokens || 0) + (usage.output_tokens || 0),
    ...(cached > 0 ? { cachedTokens: cached } : {}),
    ...(written > 0 ? { cacheWriteTokens: written } : {}),
  };
};

const parseArguments = (raw) => {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw;
  try {
    const value = JSON.parse(String(raw || ""));
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch (_) {
    return {};
  }
};

/** Responses 응답 → { text, toolCalls, tokenUsage, finish } (aiProvider generate와 같은 모양). */
export const responsesResult = (data, model = "") => {
  const output = Array.isArray(data?.output) ? data.output : [];
  const text = output
    .filter((item) => item?.type === "message")
    .flatMap((item) => (Array.isArray(item.content) ? item.content : []))
    .filter((part) => part?.type === "output_text")
    .map((part) => String(part.text || ""))
    .join("");
  const signature = packReasoning(model, output);
  const toolCalls = output
    .filter((item) => item?.type === "function_call" && item.name)
    .map((item, index) => ({
      id: String(item.call_id || item.id || ""),
      name: String(item.name).trim(),
      arguments: parseArguments(item.arguments),
      ...(index === 0 && signature ? { signature } : {}),
    }));
  const cut = data?.status === "incomplete" && data?.incomplete_details?.reason === "max_output_tokens";
  return { text, toolCalls, tokenUsage: responsesUsage(data?.usage), ...(cut ? { finish: "length" } : {}) };
};

/**
 * 이 호출이 Responses로 갈 것이면 보내고, 아니면 null(부르는 쪽이 Chat Completions로 보낸다). 측정 밖에서 모델이 이 길을
 * 거절하면(400·404) 기억하고 null을 준다. 측정이 정한 강도는 조용히 바꾸지 않고 오류로 드러낸다.
 * @param {object} args aiProvider generate 인자(apiKey·model·systemInstruction·messages·maxTokens·tools·toolChoice)
 * @param {(url: string, apiKey: string, body: object) => Promise<object>} postJson HTTP 보내기(aiProvider가 넘긴다)
 * @param {(maxTokens: number) => number} cap 추론 토큰 하한을 둔 출력 상한(aiProvider openaiReasoningCompletionCap)
 */
export const openaiResponsesGenerate = async (args, postJson, cap) => {
  const effort = openaiResponsesEffort(args.model, args.tools);
  if (!effort) return null;
  const body = openaiResponsesBody({ ...args, effort, maxOutputTokens: typeof args.maxTokens === "number" ? cap(args.maxTokens) : undefined });
  try {
    return responsesResult(await postJson(OPENAI_RESPONSES_URL, args.apiKey, body), args.model);
  } catch (err) {
    if (aiRunOverride()?.effort || ![400, 404].includes(err?.status)) throw err;
    refused.add(args.model);
    return null;
  }
};
