/**
 * OpenAI Responses API(/v1/responses)로 도구가 있는 한 번의 생성을 한다.
 *
 * 왜 따로 두나: 2026-12-18 측정에서 gpt-6-luna는 Chat Completions에 함수 도구와 reasoning_effort(none 밖)를
 * 같이 보내면 400 "Function tools with reasoning_effort are not supported for gpt-6-luna in /v1/chat/completions"를
 * 냈다. 그래서 Chat Completions 길(aiProvider.js)은 그 400 뒤 "none"으로 다시 보내 도구 턴이 늘 추론 없이 돈다.
 * 추론 강도를 실제로 주려면 Responses API를 써야 한다.
 *
 * 지금은 측정 회차가 강도를 덮어쓴 턴(services/aiRunOverride.js)에서만 이 길을 탄다. 운영 길은 그대로다.
 * 강도별 측정 결과를 보고 운영에도 쓸지 정한다.
 *
 * 중립 메시지 모양은 aiProvider.js와 같다: { role, content, toolCalls?, toolCallId? }.
 * store:false라 이전 응답의 추론 항목은 이어 붙이지 않는다(Chat Completions도 잇지 않았다).
 */
import { aiRunOverride } from "./aiRunOverride.js";

export const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";

/** 측정이 none 밖의 강도를 덮어쓴 도구 호출만 Responses로 보낸다. */
export const openaiResponsesWanted = (tools) => {
  const effort = aiRunOverride()?.effort;
  return Array.isArray(tools) && tools.length > 0 && Boolean(effort) && effort !== "none";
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

/** 중립 메시지 하나 → Responses 입력 항목들(도구 호출은 항목이 여럿). */
const toResponsesItems = (message) => {
  if (message?.role === "tool") {
    return [{ type: "function_call_output", call_id: String(message.toolCallId || ""), output: String(message.content ?? "") }];
  }
  if (message?.role === "assistant") {
    const items = [];
    const text = textOf(message.content);
    if (text) items.push({ role: "assistant", content: text });
    for (const call of Array.isArray(message.toolCalls) ? message.toolCalls : []) {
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
    input: (messages || []).flatMap(toResponsesItems),
    tools: toResponsesTools(tools),
    tool_choice: toolChoice === "none" ? "none" : "auto",
    reasoning: { effort },
    store: false,
  };
  if (systemInstruction) body.instructions = systemInstruction;
  if (typeof maxOutputTokens === "number") body.max_output_tokens = maxOutputTokens;
  return body;
};

/** Responses usage → 공통 모양(aiProviderUsage.js와 같은 칸). */
export const responsesUsage = (usage) => {
  if (!usage) return null;
  const cached = Number(usage.input_tokens_details?.cached_tokens) || 0;
  return {
    promptTokens: usage.input_tokens || 0,
    candidatesTokens: usage.output_tokens || 0,
    thoughtsTokens: usage.output_tokens_details?.reasoning_tokens || 0,
    totalTokens: usage.total_tokens || (usage.input_tokens || 0) + (usage.output_tokens || 0),
    ...(cached > 0 ? { cachedTokens: cached } : {}),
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

/** Responses 응답 → { text, toolCalls, tokenUsage } (aiProvider generate와 같은 모양). */
export const responsesResult = (data) => {
  const output = Array.isArray(data?.output) ? data.output : [];
  const text = output
    .filter((item) => item?.type === "message")
    .flatMap((item) => (Array.isArray(item.content) ? item.content : []))
    .filter((part) => part?.type === "output_text")
    .map((part) => String(part.text || ""))
    .join("");
  const toolCalls = output
    .filter((item) => item?.type === "function_call" && item.name)
    .map((item) => ({
      id: String(item.call_id || item.id || ""),
      name: String(item.name).trim(),
      arguments: parseArguments(item.arguments),
    }));
  return { text, toolCalls, tokenUsage: responsesUsage(data?.usage) };
};

/**
 * @param {object} args aiProvider generate 인자(apiKey·model·systemInstruction·messages·maxTokens·tools·toolChoice)
 * @param {(url: string, apiKey: string, body: object) => Promise<object>} postJson HTTP 보내기(aiProvider가 넘긴다)
 * @param {(maxTokens: number) => number} cap 추론 토큰 하한을 둔 출력 상한(aiProvider openaiReasoningCompletionCap)
 */
export const openaiResponsesGenerate = async (args, postJson, cap) => {
  const body = openaiResponsesBody({
    ...args,
    effort: aiRunOverride()?.effort,
    maxOutputTokens: typeof args.maxTokens === "number" ? cap(args.maxTokens) : undefined,
  });
  return responsesResult(await postJson(OPENAI_RESPONSES_URL, args.apiKey, body));
};
