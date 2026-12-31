/**
 * AI Provider Service
 * @description AI 제공자(OpenAI/Anthropic/Gemini) 추상화 계층.
 * 모든 어댑터는 Node 내장 fetch 기반으로 동작하며,
 * 메시지는 중립 형식 { role: "user" | "assistant", content: string | Array<{type:"text"|"image", ...}> }
 * 을 사용한다. image part: { type:"image", mimeType, data(base64) }.
 *
 * Gemini는 Google 약관(18세 미만 접근 가능 서비스에 사용 금지)상
 * 운영 환경에서 사용할 수 없으므로 테스트 용도로만 제공한다.
 *
 * OpenAI GPT-5 / o 계열은 Chat Completions의 max_tokens·temperature를
 * 거부하므로 max_completion_tokens로 맞춘다.
 */

import { anthropicUsage, geminiUsage, openaiUsage } from "./aiProviderUsage.js";
import { withCallCost } from "../utils/aiCost.js";
import { withAnthropicCache } from "./anthropicCache.js";
import { anthropicBetaHeaders, anthropicBodyWithoutThinking, anthropicFinish, anthropicOutputCap, anthropicThinks, anthropicTimeoutMs, packThinking, thinkingOf, withAnthropicThinking, withoutCutCall } from "./anthropicThinking.js";
import { keepRunEffort, noteRunError, runEffortOr } from "./aiRunOverride.js";
import { openaiResponsesGenerate } from "./openaiResponses.js";
import { openaiContentText, openaiToolCallsFromMessage, parseToolArguments } from "./openaiReply.js";
export { openaiContentText, openaiToolCallsFromMessage };
import { throwIfStopped, turnSignal } from "./turnStop.js"; // 사용자가 멈춘 턴은 모델을 더 부르지 않는다
import { hidePersonal } from "./aiPrivacy.js"; // 바깥으로 나가는 글의 연락처와 학생 이름을 가리고 답에서 되돌린다
import { studentNamesToHide } from "./studentNameScope.js";
import { standInReply } from "./modelStandIn.js"; // AI 작업 요청: 모델 대신 답하는 자리
const SCRIPTED_DEMO_KEY = "scripted-local-dev";
export const SCRIPTED_DEMO_ONLY_AGENT_MESSAGE =
  "로컬 데모용 가짜 키라 에이전트 모드만 쓸 수 있어요. 진짜 AI는 실제 API 키가 있는 학원에서 테스트하세요.";

/**
 * Non-agent skills still stop on the demo key here. The agent uses the
 * scripted adapter and does not come through this function.
 * @param {string} [apiKey]
 * @returns {{ text: string, toolCalls: object[], tokenUsage: object } | null}
 */
/** 로컬 데모 키인가. */
export const isScriptedDemoKey = (apiKey) => String(apiKey || "").trim() === SCRIPTED_DEMO_KEY;

const demoKeyWithoutAgent = (apiKey) => {
  if (!isScriptedDemoKey(apiKey)) return null;
  if (String(process.env.NODE_ENV || "").trim() === "production") {
    const err = new Error("AI API key is not valid");
    err.status = 401;
    err.code = "AI_INVALID_API_KEY";
    throw err;
  }
  return {
    text: SCRIPTED_DEMO_ONLY_AGENT_MESSAGE,
    toolCalls: [],
    tokenUsage: {
      promptTokens: 0,
      candidatesTokens: 0,
      thoughtsTokens: 0,
      totalTokens: 0,
    },
  };
};

/** OpenAI Chat Completions content */
export const toOpenAIContent = (content) => {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return String(content || "");
  return content
    .map((p) => {
      if (p?.type === "text") return { type: "text", text: String(p.text || "") };
      if (p?.type === "image" && p?.data) {
        return {
          type: "image_url",
          image_url: {
            url: `data:${p.mimeType || "image/jpeg"};base64,${p.data}`,
          },
        };
      }
      return null;
    })
    .filter(Boolean);
};

/** Anthropic Messages content */
export const toAnthropicContent = (content) => {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return String(content || "");
  return content
    .map((p) => {
      if (p?.type === "text") return { type: "text", text: String(p.text || "") };
      if (p?.type === "image" && p?.data) {
        return {
          type: "image",
          source: {
            type: "base64",
            media_type: p.mimeType || "image/jpeg",
            data: p.data,
          },
        };
      }
      return null;
    })
    .filter(Boolean);
};

/** Gemini parts */
export const toGeminiParts = (content) => {
  if (typeof content === "string") return [{ text: content }];
  if (!Array.isArray(content)) return [{ text: String(content || "") }];
  const parts = [];
  for (const p of content) {
    if (p?.type === "text" && p.text != null) {
      parts.push({ text: String(p.text) });
    } else if (p?.type === "image" && p?.data) {
      parts.push({
        inlineData: {
          mimeType: p.mimeType || "image/jpeg",
          data: p.data,
        },
      });
    }
  }
  return parts.length > 0 ? parts : [{ text: "" }];
};

const DEFAULT_MAX_TOKENS = 8192;

export const AI_PROVIDERS = {
  openai: {
    label: "OpenAI",
    defaultModel: "gpt-6-luna",
  },
  anthropic: {
    label: "Anthropic",
    // 키 저장 전 임시값. 종료된 모델이면 키 테스트가 ListModels에서 대체 모델을 고른다.
    defaultModel: "claude-sonnet-5-5",
  },
  gemini: {
    label: "Google Gemini (테스트용)",
    // 신규 키에는 gemini-2.5-flash가 제공되지 않음 (Google 2026 정책)
    defaultModel: "gemini-3.6-flash",
    // 약관상 18세 미만이 쓰는 서비스에 쓸 수 없다. 이 제공자를 고른 학원에서는 학생에게 AI를 닫는다(services/aiCredentials.js isStudentAiClosed).
    testOnly: true,
  },
};

export const isValidProvider = (provider) =>
  typeof provider === "string" && provider in AI_PROVIDERS;

/**
 * Academy 문서에서 제공자 결정 (기존 아카데미는 gemini 키만 저장되어 있으므로 gemini로 폴백)
 */
export const resolveProvider = (provider) =>
  isValidProvider(provider) ? provider : "gemini";

export const isTestOnlyProvider = (provider) => AI_PROVIDERS[resolveProvider(provider)].testOnly === true;

export const resolveModel = (provider, model) =>
  model || AI_PROVIDERS[resolveProvider(provider)].defaultModel;

/**
 * 제공자 ListModels 결과에서 실제 사용 가능한 모델을 고른다.
 * preferred가 목록에 있으면 그대로 쓰고, 없으면 OpenAI 기본 모델(gpt-6-luna), 그다음 저렴·빠른 계열을 우선한다.
 * @param {Array<{name: string, displayName?: string}>} models
 * @param {string} [preferred]
 * @returns {string|null}
 */
export const pickPreferredModel = (models, preferred) => {
  if (!models?.length) return null;
  if (preferred && models.some((m) => m.name === preferred)) {
    return preferred;
  }

  const usable = models.filter(
    (m) => !/image|tts|embed|whisper|moderation|realtime|audio/i.test(m.name)
  );
  const pool = usable.length ? usable : models;

  const patterns = [
    /^gpt-6-luna$/i,
    /^gpt-4o-mini$/i,
    /^gpt-4o-mini/i,
    /^gpt-4\.1-mini/i,
    /^gpt-4o(?!.*mini)/i,
    /claude-sonnet/i,
    /claude-.*sonnet/i,
    /gemini-.*flash(?!.*image)/i,
    /flash(?!.*image)/i,
    /mini/i,
  ];
  for (const re of patterns) {
    const hit = pool.find((m) => re.test(m.name));
    if (hit) return hit.name;
  }
  return pool[0].name;
};

/** 생성 요청 기본 타임아웃 (ms) — 무응답 hang 방지 */
const DEFAULT_GENERATE_TIMEOUT_MS = 90_000;

/**
 * timeout이 있는 fetch. AbortError는 status=504로 정규화한다.
 */
const fetchWithTimeout = async (
  url,
  options = {},
  timeoutMs = DEFAULT_GENERATE_TIMEOUT_MS
) => {
  const controller = new AbortController();
  throwIfStopped();
  const external = options.signal ?? turnSignal();
  const onExternalAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener("abort", onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    throwIfStopped();
    if (err?.name === "AbortError") {
      const timeoutErr = new Error(
        `AI 응답 시간이 초과되었습니다. (${Math.round(timeoutMs / 1000)}초)`
      );
      timeoutErr.status = 504;
      timeoutErr.code = "AI_TIMEOUT";
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (external) external.removeEventListener("abort", onExternalAbort);
  }
};

/**
 * HTTP 에러를 status 정보와 함께 throw
 */
const throwHttpError = async (response, provider) => {
  let detail = "";
  let apiMessage = "";
  try {
    const body = await response.text();
    detail = body.slice(0, 500);
    try {
      apiMessage = JSON.parse(body)?.error?.message || "";
    } catch (_) {}
  } catch (_) {}
  const err = new Error(
    `${provider} API error (${response.status}): ${detail}`
  );
  err.status = response.status;
  err.apiMessage = apiMessage;
  throw noteRunError(err);
};

/**
 * SSE 응답 바디에서 data 페이로드를 순회
 */
async function* iterateSSE(response) {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of response.body) {
    throwIfStopped();
    buffer += decoder.decode(chunk, { stream: true });
    let idx;
    while ((idx = buffer.indexOf("\n\n")) !== -1) {
      const rawEvent = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const data = rawEvent
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n");
      if (data) yield data;
    }
  }
}

/* ==========================================================================
 * OpenAI (Chat Completions API)
 * GPT-5 / o-series는 max_tokens·temperature를 거부한다.
 * max_completion_tokens를 쓰고 temperature는 생략한다.
 * ========================================================================== */

const OPENAI_COMPLETIONS_URL = "https://api.openai.com/v1/chat/completions";
const OPENAI_REASONING_TOKEN_FLOOR = 4096;
const OPENAI_REASONING_PROBE_FLOOR = 256;
/** Models whose 400 said function tools need reasoning_effort "none". */
const openaiNoneEffortWithTools = new Set();

const openaiModelKey = (model) => String(model || "").trim().toLowerCase();

export const resetOpenAINoneReasoningEffortCache = () => {
  openaiNoneEffortWithTools.clear();
};

/**
 * gpt-5.6-* rejects function tools unless reasoning_effort is "none".
 * Other gpt-5 models keep "low" until one of them returns that 400.
 * @param {string} [model]
 * @param {unknown[]|undefined} tools
 * @returns {"low"|"none"}
 */
export const openaiReasoningEffort = (model, tools) => {
  const hasTools = Array.isArray(tools) && tools.length > 0;
  if (!hasTools) return "low";
  const id = openaiModelKey(model);
  if (/^gpt-5\.6-/i.test(id) || openaiNoneEffortWithTools.has(id)) return "none";
  return "low";
};

const rememberOpenAINoneEffort = (model) => {
  const id = openaiModelKey(model);
  if (id) openaiNoneEffortWithTools.add(id);
};

/**
 * GPT-5·o 계열은 Chat Completions에서 max_completion_tokens를 요구한다.
 * gpt-4o / gpt-4.1 / chatgpt-* 는 기존 max_tokens를 유지한다.
 * @param {string} [model]
 * @returns {boolean}
 */
export const openaiUsesCompletionTokens = (model) => {
  const id = String(model || "");
  if (/^gpt-4/i.test(id) || /^chatgpt/i.test(id)) return false;
  // gpt-6 이후도 추론 모델이다. 빠뜨리면 max_tokens·temperature로 보내 400을 두 번 겪는다.
  return /^(gpt-[5-9]|o[1-9])/i.test(id);
};

/**
 * 추론 토큰이 답변 예산을 잠식하지 않도록 하한을 둔다.
 * 키 테스트(32 토큰)처럼 작은 프로브는 소폭만 올린다.
 * @param {number} maxTokens
 * @returns {number}
 */
export const openaiReasoningCompletionCap = (maxTokens) => {
  if (maxTokens < 256) return Math.max(maxTokens, OPENAI_REASONING_PROBE_FLOOR);
  return Math.max(maxTokens, OPENAI_REASONING_TOKEN_FLOOR);
};

/** OpenAI and Anthropic accept native tools. Gemini stays on the text protocol. */
export const providerSupportsNativeTools = (provider) => {
  const resolved = resolveProvider(provider);
  return resolved === "openai" || resolved === "anthropic";
};

/**
 * Neutral tool defs: { name, description, parameters } (JSON Schema).
 * Identity fields are not part of the schema; the server still drops them.
 */
export const toOpenAITools = (tools) =>
  (tools || []).map((tool) => ({
    type: "function",
    function: {
      name: tool.name,
      description: tool.description || "",
      parameters: tool.parameters || { type: "object", properties: {} },
    },
  }));

export const toAnthropicTools = (tools) =>
  (tools || []).map((tool) => ({
    name: tool.name,
    description: tool.description || "",
    input_schema: tool.parameters || { type: "object", properties: {} },
  }));

const toOpenAIMessage = (message) => {
  if (message?.role === "tool") {
    return {
      role: "tool",
      tool_call_id: String(message.toolCallId || ""),
      content: String(message.content ?? ""),
    };
  }
  if (message?.role === "assistant" && Array.isArray(message.toolCalls) && message.toolCalls.length) {
    const text = typeof message.content === "string" ? message.content : "";
    return {
      role: "assistant",
      content: text ? toOpenAIContent(text) : null,
      tool_calls: message.toolCalls.map((call) => ({
        id: String(call.id || ""),
        type: "function",
        function: {
          name: String(call.name || ""),
          arguments:
            typeof call.arguments === "string"
              ? call.arguments
              : JSON.stringify(call.arguments || {}),
        },
      })),
    };
  }
  return {
    role: message.role,
    content: toOpenAIContent(message.content),
  };
};

/**
 * GPT-5 / o-series용 Chat Completions 본문.
 * chat 전용 모델(id에 chat)에는 reasoning_effort를 넣지 않는다.
 * tools가 있으면 Chat Completions tools + tool_choice.
 * gpt-5.6-* 는 도구와 함께 reasoning_effort "none"만 받는다. 다른 gpt-5는 "low".
 * toolChoice "none"은 도구 정의를 유지한 채 호출을 막는다.
 */
export const openaiBuildBody = ({
  model,
  systemInstruction,
  messages,
  temperature,
  maxTokens,
  tools,
  toolChoice,
}) => {
  const body = {
    model,
    messages: [
      ...(systemInstruction
        ? [{ role: "system", content: systemInstruction }]
        : []),
      ...(messages || []).map(toOpenAIMessage),
    ],
  };
  if (Array.isArray(tools) && tools.length) {
    body.tools = toOpenAITools(tools);
    body.tool_choice = toolChoice === "none" ? "none" : "auto";
  }
  const reasoning = openaiUsesCompletionTokens(model);
  if (!reasoning && typeof temperature === "number") {
    body.temperature = temperature;
  }
  if (typeof maxTokens === "number") {
    if (reasoning) {
      body.max_completion_tokens = openaiReasoningCompletionCap(maxTokens);
    } else {
      body.max_tokens = maxTokens;
    }
  }
  if (reasoning && !/chat/i.test(String(model || ""))) {
    body.reasoning_effort = runEffortOr(openaiReasoningEffort(model, tools));
  }
  return body;
};

/**
 * 400 unsupported_parameter 에 맞춰 본문을 한 번 보정한다.
 * @param {Record<string, unknown>} body
 * @param {{status?: number, apiMessage?: string, message?: string}} err
 * @returns {Record<string, unknown>|null}
 */
export const openaiBodyForUnsupportedParams = (body, err) => {
  if (err?.status !== 400 || !body || typeof body !== "object") return null;
  const msg = String(err.apiMessage || err.message || "").toLowerCase();
  if (!msg) return null;

  const next = { ...body };
  let changed = false;

  if (next.max_tokens != null && /\bmax_tokens\b/.test(msg)) {
    next.max_completion_tokens = next.max_tokens;
    delete next.max_tokens;
    delete next.temperature;
    changed = true;
  } else if (
    next.max_completion_tokens != null &&
    /max_completion_tokens/.test(msg) &&
    /unsupported/.test(msg) &&
    !/\bmax_tokens\b/.test(msg)
  ) {
    next.max_tokens = next.max_completion_tokens;
    delete next.max_completion_tokens;
    changed = true;
  }

  if (next.temperature != null && /temperature/.test(msg)) {
    delete next.temperature;
    changed = true;
  }
  // gpt-5.6-* : "set reasoning_effort to 'none'". Deleting it uses the
  // default effort and fails again, so follow the hint. Other rejections
  // still drop the field.
  if (/reasoning_effort/.test(msg) && /reasoning_effort to ['"]?none\b/.test(msg)) {
    if (next.reasoning_effort !== "none") {
      next.reasoning_effort = "none";
      changed = true;
    }
  } else if (next.reasoning_effort != null && /reasoning_effort/.test(msg)) {
    delete next.reasoning_effort;
    changed = true;
  }

  return changed ? next : null;
};

const openaiCompletionsHeaders = (apiKey) => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${apiKey}`,
});

const openaiPostJson = async (url, apiKey, body) => {
  const response = await fetchWithTimeout(url, { method: "POST", headers: openaiCompletionsHeaders(apiKey), body: JSON.stringify(body) });
  if (!response.ok) await throwHttpError(response, "openai");
  return response.json();
};

const openaiPostCompletions = async (apiKey, body, timeoutMs) => {
  const send = async (payload) => {
    const response = await fetchWithTimeout(
      OPENAI_COMPLETIONS_URL,
      {
        method: "POST",
        headers: openaiCompletionsHeaders(apiKey),
        body: JSON.stringify(payload),
      },
      timeoutMs
    );
    if (!response.ok) await throwHttpError(response, "openai");
    return response;
  };

  // 400 안내에 맞춰 본문을 고쳐 두 번까지 다시 보낸다(예: low → none → 필드 없음).
  let current = body;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await send(current);
    } catch (err) {
      const retried = attempt < 2 ? keepRunEffort(current, openaiBodyForUnsupportedParams(current, err)) : null;
      if (!retried) throw err;
      if (retried.reasoning_effort === "none" && current.reasoning_effort !== "none") {
        rememberOpenAINoneEffort(body.model);
      }
      current = retried;
    }
  }
};

// 추론 모델의 도구 호출은 Responses API로(services/openaiResponses.js: Chat Completions는 도구+강도를 거부).
const openaiGenerate = async (args) => {
  const reasoned = await openaiResponsesGenerate(args, openaiPostJson, openaiReasoningCompletionCap);
  if (reasoned) return reasoned;
  const data = await (await openaiPostCompletions(args.apiKey, openaiBuildBody(args))).json();
  const message = data.choices?.[0]?.message;
  return {
    text: openaiContentText(message?.content),
    toolCalls: openaiToolCallsFromMessage(message),
    tokenUsage: openaiUsage(data.usage),
    ...(data.choices?.[0]?.finish_reason === "length" ? { finish: "length" } : {}), // 끊긴 답(agent/finalChecks.js)
  };
};

const openaiGenerateStream = async (
  { apiKey, model, systemInstruction, messages, temperature, maxTokens },
  onText
) => {
  const body = openaiBuildBody({
    model,
    systemInstruction,
    messages,
    temperature,
    maxTokens,
  });
  body.stream = true;
  body.stream_options = { include_usage: true };

  const response = await openaiPostCompletions(apiKey, body, 120_000);

  let fullText = "";
  let tokenUsage = null;
  for await (const data of iterateSSE(response)) {
    if (data === "[DONE]") break;
    let parsed;
    try {
      parsed = JSON.parse(data);
    } catch (_) {
      continue;
    }
    const delta = openaiContentText(parsed.choices?.[0]?.delta?.content);
    if (delta) {
      fullText += delta;
      onText(delta);
    }
    if (parsed.usage) tokenUsage = openaiUsage(parsed.usage);
  }
  return { text: fullText, tokenUsage };
};

const openaiListModels = async ({ apiKey }) => {
  const response = await fetch("https://api.openai.com/v1/models", {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!response.ok) await throwHttpError(response, "openai");

  const data = await response.json();
  const excluded = [
    "embedding",
    "whisper",
    "tts",
    "dall-e",
    "audio",
    "realtime",
    "moderation",
    "image",
    "transcribe",
    "search",
    "instruct",
    "babbage",
    "davinci",
  ];
  return (data.data || [])
    .filter(
      (m) =>
        /^(gpt|o\d|chatgpt)/.test(m.id) &&
        !excluded.some((keyword) => m.id.includes(keyword))
    )
    .sort((a, b) => (b.created || 0) - (a.created || 0))
    .map((m) => ({ name: m.id, displayName: m.id }));
};

/* ==========================================================================
 * Anthropic (Messages API)
 * ========================================================================== */

const ANTHROPIC_VERSION = "2023-06-01";

const anthropicHeaders = (apiKey) => ({
  "Content-Type": "application/json",
  "x-api-key": apiKey,
  "anthropic-version": ANTHROPIC_VERSION,
});

const anthropicBlocks = (content) => {
  if (typeof content === "string") return [{ type: "text", text: content }];
  if (Array.isArray(content)) return content;
  return [{ type: "text", text: String(content || "") }];
};

const mergeAnthropicContent = (a, b) => {
  if (typeof a === "string" && typeof b === "string") return `${a}\n\n${b}`;
  return [...anthropicBlocks(a), ...anthropicBlocks(b)];
};

const prepareAnthropicMessage = (message, model) => {
  if (message?.role === "tool") {
    return {
      role: "user",
      content: [
        {
          type: "tool_result",
          tool_use_id: String(message.toolCallId || ""),
          content: String(message.content ?? ""),
        },
      ],
    };
  }
  if (message?.role === "assistant" && Array.isArray(message.toolCalls) && message.toolCalls.length) {
    const blocks = thinkingOf(model, message.toolCalls); // 앞 걸음의 생각(anthropicThinking.js)
    const text = typeof message.content === "string" ? message.content.trim() : "";
    if (text) blocks.push({ type: "text", text });
    for (const call of message.toolCalls) {
      blocks.push({
        type: "tool_use",
        id: String(call.id || ""),
        name: String(call.name || ""),
        input: parseToolArguments(call.arguments),
      });
    }
    return { role: "assistant", content: blocks };
  }
  const role = message?.role === "assistant" ? "assistant" : "user";
  return { role, content: toAnthropicContent(message?.content) };
};

/**
 * Anthropic은 user/assistant 역할이 교대로 나와야 하므로 연속된 같은 역할 메시지를 병합
 */
const anthropicMergeMessages = (messages, model) => {
  const merged = [];
  for (const raw of messages || []) {
    const message = prepareAnthropicMessage(raw, model);
    const last = merged[merged.length - 1];
    if (last && last.role === message.role) {
      last.content = mergeAnthropicContent(last.content, message.content);
    } else {
      merged.push({ role: message.role, content: message.content });
    }
  }
  // 첫 메시지는 user여야 함
  if (merged.length > 0 && merged[0].role !== "user") {
    merged.unshift({ role: "user", content: "(대화 시작)" });
  }
  return merged;
};

export const anthropicToolCallsFromContent = (content) =>
  (Array.isArray(content) ? content : [])
    .filter((block) => block?.type === "tool_use")
    .map((block) => ({
      id: String(block.id || ""),
      name: String(block.name || "").trim(),
      arguments: parseToolArguments(block.input),
    }))
    .filter((call) => call.name);

/**
 * 샘플링 파라미터(temperature·top_p·top_k).
 * Claude Opus 4.7 이후·Sonnet 5·Haiku 5 등 새 모델은 기본값이 아닌 temperature를 400으로 거부한다.
 * 새 모델은 계속 나오므로 "받는 모델"(이미 출시된 옛 모델)만 목록으로 두고, 모르는 모델은 보내지 않는다.
 * 목록에 있는데도 400이 나오면 그 모델을 기억해 두고 temperature 없이 다시 보낸다.
 */
const anthropicNoSampling = new Set();

const anthropicModelKey = (model) => String(model || "").trim().toLowerCase();

export const resetAnthropicSamplingCache = () => {
  anthropicNoSampling.clear();
};

/**
 * @param {string} [model]
 * @returns {boolean} temperature를 보내도 되는 모델인가
 */
export const anthropicAcceptsSampling = (model) => {
  const id = anthropicModelKey(model);
  if (!id || anthropicNoSampling.has(id)) return false;
  // claude-3-5-sonnet-latest, claude-3-haiku-20240307, claude-2.1, claude-instant-1.2
  if (/^claude-(?:instant|2|3)\b/.test(id)) return true;
  // claude-sonnet-4-20250514, claude-opus-4-1, claude-haiku-4-5-20251001, claude-sonnet-4-6
  const m = id.match(
    /^claude-(?:opus|sonnet|haiku)-4(?:-(\d{1,2}))?(?:-\d{8}|-latest)?$/
  );
  if (!m) return false;
  const minor = m[1] ? Number(m[1]) : 0;
  return minor <= 6;
};

const rememberAnthropicNoSampling = (model) => {
  const id = anthropicModelKey(model);
  if (id) anthropicNoSampling.add(id);
};

/**
 * 400이 샘플링 파라미터 때문이면 그 필드를 뺀 본문을 돌려준다.
 * @returns {Record<string, unknown>|null}
 */
export const anthropicBodyWithoutSampling = (body, err) => {
  if (err?.status !== 400 || !body || typeof body !== "object") return null;
  const msg = String(err.apiMessage || err.message || "").toLowerCase();
  if (!/\b(temperature|top_p|top_k)\b/.test(msg)) return null;
  const keys = ["temperature", "top_p", "top_k"].filter((k) => k in body);
  if (!keys.length) return null;
  const next = { ...body };
  for (const k of keys) delete next[k];
  return next;
};

/** Messages API 호출. 샘플링 파라미터 400이면 한 번만 고쳐 다시 보낸다. */
const anthropicPostMessages = async (apiKey, body, timeoutMs) => {
  const send = async (payload) => {
    const response = await fetchWithTimeout(
      "https://api.anthropic.com/v1/messages",
      {
        method: "POST",
        headers: { ...anthropicHeaders(apiKey), ...anthropicBetaHeaders(payload) },
        body: JSON.stringify(payload),
      },
      timeoutMs
    );
    if (!response.ok) await throwHttpError(response, "anthropic");
    return response;
  };
  try {
    return await send(body);
  } catch (err) {
    const unthought = anthropicBodyWithoutThinking(body, err);
    if (unthought) return send(unthought);
    const retried = anthropicBodyWithoutSampling(body, err);
    if (!retried) throw err;
    rememberAnthropicNoSampling(body.model);
    return send(retried);
  }
};

// 캐시 지정은 services/anthropicCache.js(지정이 없으면 Anthropic은 캐시를 읽지 않는다).
const buildAnthropicBody = ({
  model,
  systemInstruction,
  messages,
  temperature,
  maxTokens,
  tools,
  toolChoice,
}) => ({
  model,
  // 생각도 이 한도에서 나가므로 생각하는 모델에는 그 몫을 더한다(anthropicThinking.js).
  max_tokens: typeof maxTokens !== "number" ? DEFAULT_MAX_TOKENS : anthropicThinks(model) ? anthropicOutputCap(maxTokens) : maxTokens,
  ...(typeof temperature === "number" && anthropicAcceptsSampling(model)
    ? { temperature }
    : {}),
  ...(systemInstruction ? { system: systemInstruction } : {}),
  ...(Array.isArray(tools) && tools.length
    ? {
        tools: toAnthropicTools(tools),
        tool_choice: toolChoice === "none" ? { type: "none" } : { type: "auto" },
      }
    : {}),
  messages: anthropicMergeMessages(messages, model),
});
export const anthropicBuildBody = (args) => withAnthropicCache(withAnthropicThinking(buildAnthropicBody(args)), args.tools);

const anthropicGenerate = async ({
  apiKey,
  model,
  systemInstruction,
  messages,
  temperature,
  maxTokens,
  tools,
  toolChoice,
}) => {
  const response = await anthropicPostMessages(
    apiKey,
    anthropicBuildBody({ model, systemInstruction, messages, temperature, maxTokens, tools, toolChoice }), anthropicTimeoutMs(model)
  );

  const data = await response.json();
  const text = (data.content || [])
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
  const thought = packThinking(model, data.content);
  return {
    text,
    toolCalls: anthropicToolCallsFromContent(withoutCutCall(data)).map((call, i) => (i === 0 && thought ? { ...call, signature: thought } : call)),
    tokenUsage: anthropicUsage(data.usage),
    ...anthropicFinish(data),
  };
};

const anthropicGenerateStream = async (
  { apiKey, model, systemInstruction, messages, temperature, maxTokens },
  onText
) => {
  const body = anthropicBuildBody({
    model,
    systemInstruction,
    messages,
    temperature,
    maxTokens,
  });
  body.stream = true;

  const response = await anthropicPostMessages(apiKey, body, 120_000);

  let fullText = "";
  let usage = {}; // 입력·캐시 수는 처음에, 출력 수는 끝에 온다
  for await (const data of iterateSSE(response)) {
    let parsed;
    try {
      parsed = JSON.parse(data);
    } catch (_) {
      continue;
    }
    if (parsed.type === "message_start") {
      usage = { ...parsed.message?.usage, output_tokens: 0 };
    } else if (
      parsed.type === "content_block_delta" &&
      parsed.delta?.type === "text_delta"
    ) {
      fullText += parsed.delta.text;
      onText(parsed.delta.text);
    } else if (parsed.type === "message_delta") {
      usage.output_tokens = parsed.usage?.output_tokens || usage.output_tokens;
    } else if (parsed.type === "error") {
      const err = new Error(
        `anthropic stream error: ${parsed.error?.message || "unknown"}`
      );
      err.status = parsed.error?.type === "overloaded_error" ? 529 : 500;
      throw err;
    }
  }
  const tokenUsage = anthropicUsage(usage);
  return { text: fullText, tokenUsage: tokenUsage.totalTokens ? tokenUsage : null };
};

const anthropicListModels = async ({ apiKey }) => {
  const response = await fetch(
    "https://api.anthropic.com/v1/models?limit=100",
    { headers: anthropicHeaders(apiKey) }
  );
  if (!response.ok) await throwHttpError(response, "anthropic");

  const data = await response.json();
  return (data.data || []).map((m) => ({
    name: m.id,
    displayName: m.display_name || m.id,
  }));
};

/* ==========================================================================
 * Google Gemini (generativelanguage REST API) - 테스트 전용
 * ========================================================================== */

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

/**
 * 이음오피스 아이디어 6(2026-12-13): Gemini 네이티브 함수 호출 시험. 기본은 펜스(글 속 호출)이고,
 * ALTER_GEMINI_TOOLS=native일 때만 alter/providers/llm.js가 도구를 넘긴다. 펜스 경로는 tools를 넘기지 않아 그대로다.
 * 도구 결과(role "tool")는 functionResponse, 도구를 부른 모델 말은 functionCall로 바꾼다.
 * Gemini 3은 함수 호출 파트의 thoughtSignature를 다음 요청에 그대로 돌려받아야 하므로 호출에 붙여 둔다.
 */
export const toGeminiContents = (messages = []) => {
  const contents = [];
  for (const m of messages) {
    if (m?.role === "tool") {
      const part = {
        functionResponse: {
          name: String(m.name || ""),
          ...(m.toolCallId && !String(m.toolCallId).startsWith("call_") ? { id: String(m.toolCallId) } : {}),
          response: { content: String(m.content ?? "") },
        },
      };
      const last = contents[contents.length - 1];
      // 한 차례에 부른 여러 도구의 결과는 한 user 말에 모은다.
      if (last?.role === "user" && last.parts.every((one) => one.functionResponse)) last.parts.push(part);
      else contents.push({ role: "user", parts: [part] });
      continue;
    }
    if (m?.role === "assistant" && Array.isArray(m.toolCalls) && m.toolCalls.length) {
      const text = typeof m.content === "string" ? m.content : "";
      contents.push({
        role: "model",
        parts: [
          ...(text ? [{ text }] : []),
          ...m.toolCalls.map((call) => ({
            functionCall: {
              name: String(call.name || ""),
              args: call.arguments && typeof call.arguments === "object" ? call.arguments : {},
              ...(call.id && !String(call.id).startsWith("call_") ? { id: String(call.id) } : {}),
            },
            ...(call.signature ? { thoughtSignature: String(call.signature) } : {}),
          })),
        ],
      });
      continue;
    }
    contents.push({
      role: m?.role === "assistant" ? "model" : "user",
      parts: toGeminiParts(m?.content),
    });
  }
  return contents;
};

const GEMINI_TOOL_MODES = { auto: "AUTO", none: "NONE", required: "ANY", any: "ANY" };

export const geminiBuildBody = ({
  systemInstruction,
  messages,
  temperature,
  maxTokens,
  tools,
  toolChoice,
}) => ({
  ...(systemInstruction
    ? { systemInstruction: { parts: [{ text: systemInstruction }] } }
    : {}),
  contents: toGeminiContents(messages),
  ...(Array.isArray(tools) && tools.length
    ? {
        // parametersJsonSchema는 JSON Schema를 그대로 받는다(OpenAPI 부분집합으로 바꾸지 않아도 된다).
        tools: [
          {
            functionDeclarations: tools.map((tool) => ({
              name: tool.name,
              description: tool.description || "",
              parametersJsonSchema: tool.parameters || { type: "object", properties: {} },
            })),
          },
        ],
        toolConfig: { functionCallingConfig: { mode: GEMINI_TOOL_MODES[String(toolChoice || "auto")] || "AUTO" } },
      }
    : {}),
  // 강의계획서 등 구조화 생성에서는 thinking 토큰을 최소화
  generationConfig: {
    thinkingConfig: {
      thinkingBudget: 0,
    },
    ...(typeof temperature === "number" ? { temperature } : {}),
    ...(typeof maxTokens === "number" ? { maxOutputTokens: maxTokens } : {}),
  },
});

/** 응답의 functionCall 파트 → 중립 toolCalls(thoughtSignature는 signature로 붙여 둔다). */
export const geminiToolCalls = (data) =>
  (data?.candidates?.[0]?.content?.parts || [])
    .filter((part) => part?.functionCall?.name)
    .map((part, index) => ({
      id: String(part.functionCall.id || `gemini_${index}`),
      name: String(part.functionCall.name).trim(),
      arguments: part.functionCall.args && typeof part.functionCall.args === "object" ? part.functionCall.args : {},
      ...(part.thoughtSignature ? { signature: String(part.thoughtSignature) } : {}),
    }));

const geminiExtractText = (data) =>
  (data.candidates?.[0]?.content?.parts || [])
    // Gemini thinking 모델은 thought 파트와 본문 파트를 함께 보냄
    .filter((part) => !part.thought && typeof part.text === "string")
    .map((part) => part.text)
    .join("");

const geminiNormalizeModel = (model) =>
  String(model || "").replace(/^models\//, "");

const geminiGenerate = async ({
  apiKey,
  model,
  systemInstruction,
  messages,
  temperature,
  maxTokens,
  tools,
  toolChoice,
}) => {
  const modelId = geminiNormalizeModel(model);
  let body = geminiBuildBody({
    systemInstruction,
    messages,
    temperature,
    maxTokens,
    tools,
    toolChoice,
  });
  const geminiHeaders = {
    "Content-Type": "application/json",
    "x-goog-api-key": apiKey,
  };
  let response = await fetchWithTimeout(
    `${GEMINI_BASE}/models/${encodeURIComponent(modelId)}:generateContent`,
    {
      method: "POST",
      headers: geminiHeaders,
      body: JSON.stringify(body),
    },
    120_000
  );
  // thinkingBudget를 지원하지 않는 모델이면 thinking 설정만 제거하고 재시도
  if (response.status === 400) {
    const nextConfig = { ...(body.generationConfig || {}) };
    delete nextConfig.thinkingConfig;
    body = {
      ...body,
      generationConfig:
        Object.keys(nextConfig).length > 0 ? nextConfig : undefined,
    };
    response = await fetchWithTimeout(
      `${GEMINI_BASE}/models/${encodeURIComponent(modelId)}:generateContent`,
      {
        method: "POST",
        headers: geminiHeaders,
        body: JSON.stringify(body),
      },
      120_000
    );
  }
  if (!response.ok) await throwHttpError(response, "gemini");

  const data = await response.json();
  const toolCalls = geminiToolCalls(data);
  return {
    text: geminiExtractText(data),
    tokenUsage: geminiUsage(data.usageMetadata),
    ...(toolCalls.length ? { toolCalls } : {}),
    finishReason: data.candidates?.[0]?.finishReason,
  };
};

const geminiGenerateStream = async (
  { apiKey, model, systemInstruction, messages, temperature, maxTokens },
  onText
) => {
  const modelId = geminiNormalizeModel(model);
  let body = geminiBuildBody({
    systemInstruction,
    messages,
    temperature,
    maxTokens,
  });
  const geminiStreamHeaders = {
    "Content-Type": "application/json",
    "x-goog-api-key": apiKey,
  };
  let response = await fetchWithTimeout(
    `${GEMINI_BASE}/models/${encodeURIComponent(
      modelId
    )}:streamGenerateContent?alt=sse`,
    {
      method: "POST",
      headers: geminiStreamHeaders,
      body: JSON.stringify(body),
    },
    120_000
  );
  if (response.status === 400) {
    const nextConfig = { ...(body.generationConfig || {}) };
    delete nextConfig.thinkingConfig;
    body = {
      ...body,
      generationConfig:
        Object.keys(nextConfig).length > 0 ? nextConfig : undefined,
    };
    response = await fetchWithTimeout(
      `${GEMINI_BASE}/models/${encodeURIComponent(
        modelId
      )}:streamGenerateContent?alt=sse`,
      {
        method: "POST",
        headers: geminiStreamHeaders,
        body: JSON.stringify(body),
      },
      120_000
    );
  }
  if (!response.ok) await throwHttpError(response, "gemini");

  let fullText = "";
  let tokenUsage = null;
  for await (const data of iterateSSE(response)) {
    let parsed;
    try {
      parsed = JSON.parse(data);
    } catch (_) {
      continue;
    }
    const chunkText = geminiExtractText(parsed);
    if (chunkText) {
      fullText += chunkText;
      onText(chunkText);
    }
    if (parsed.usageMetadata) tokenUsage = geminiUsage(parsed.usageMetadata);
  }

  // 스트림이 비어 있으면(thinking만 온 경우 등) non-stream으로 한 번 더 시도
  if (!fullText.trim()) {
    const fallback = await geminiGenerate({
      apiKey,
      model,
      systemInstruction,
      messages,
      temperature,
      maxTokens,
    });
    if (fallback.text) {
      onText(fallback.text);
    }
    return fallback;
  }

  return { text: fullText, tokenUsage };
};

const geminiListModels = async ({ apiKey }) => {
  const response = await fetch(
    `${GEMINI_BASE}/models?key=${encodeURIComponent(apiKey)}`
  );
  if (!response.ok) await throwHttpError(response, "gemini");

  const data = await response.json();
  return (data.models || [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => ({
      name: m.name.replace("models/", ""),
      displayName: m.displayName,
    }));
};

/* ==========================================================================
 * Public API
 * ========================================================================== */

const adapters = {
  openai: {
    generate: openaiGenerate,
    generateStream: openaiGenerateStream,
    listModels: openaiListModels,
  },
  anthropic: {
    generate: anthropicGenerate,
    generateStream: anthropicGenerateStream,
    listModels: anthropicListModels,
  },
  gemini: {
    generate: geminiGenerate,
    generateStream: geminiGenerateStream,
    listModels: geminiListModels,
  },
};

const getAdapter = (provider) => adapters[resolveProvider(provider)];

/** 요청 하나의 원가를 사용량에 붙인다(긴 입력 단가는 요청마다 달라 여기서만 가릴 수 있다). */
const withResultCost = (result, provider, model) =>
  result?.tokenUsage ? { ...result, tokenUsage: withCallCost(result.tokenUsage, { provider, model }) } : result;

/**
 * 텍스트 생성 (non-streaming)
 * @param {Object} params
 * @param {string} params.provider - "openai" | "anthropic" | "gemini"
 * @param {string} params.apiKey
 * @param {string} [params.model]
 * @param {string} [params.systemInstruction]
 * @param {Array<{role: "user"|"assistant", content: string}>} params.messages
 * @returns {Promise<{text: string, tokenUsage: Object|null}>}
 */
export const generateText = async ({
  provider,
  apiKey,
  model,
  systemInstruction,
  messages,
  temperature,
  maxTokens,
  tools,
  toolChoice,
  geminiNativeTools = false,
}) => {
  const blocked = standInReply({ systemInstruction, messages }) || demoKeyWithoutAgent(apiKey);
  if (blocked) return blocked;
  const resolvedProvider = resolveProvider(provider);
  // Gemini는 펜스(글 속 호출)가 기본이다. 네이티브 함수 호출은 Alter 시험 경로가 geminiNativeTools로 켤 때만(ALTER_GEMINI_TOOLS=native).
  const nativeTools =
    providerSupportsNativeTools(resolvedProvider) || (resolvedProvider === "gemini" && geminiNativeTools === true)
      ? tools
      : undefined;
  const usedModel = resolveModel(resolvedProvider, model);
  const { request, restore } = hidePersonal({ systemInstruction, messages, studentNames: await studentNamesToHide() });
  const result = await getAdapter(resolvedProvider).generate({
    apiKey,
    model: usedModel,
    ...request,
    temperature,
    maxTokens,
    tools: nativeTools,
    toolChoice: nativeTools ? toolChoice : undefined,
  });
  return withResultCost(restore(result), resolvedProvider, usedModel);
};

/**
 * 텍스트 생성 (streaming)
 * @param {Object} params - generateText와 동일
 * @param {(text: string, show: (text: string) => string) => void} onText - 청크 텍스트 콜백. 청크에는 가린 연락처와 이름이 별칭으로 들어 있다.
 *   show는 모은 글의 별칭을 되돌린다(별칭이 청크 사이에서 잘리므로 청크마다 부르지 않는다).
 * @returns {Promise<{text: string, tokenUsage: Object|null}>}
 */
export const generateTextStream = async (
  {
    provider,
    apiKey,
    model,
    systemInstruction,
    messages,
    temperature,
    maxTokens,
    tools,
    toolChoice,
  },
  onText
) => {
  const blocked = standInReply({ systemInstruction, messages }) || demoKeyWithoutAgent(apiKey);
  if (blocked) {
    if (blocked.text && typeof onText === "function") onText(blocked.text);
    return blocked;
  }
  const resolvedProvider = resolveProvider(provider);
  const usedModel = resolveModel(resolvedProvider, model);
  const { request, restore } = hidePersonal({ systemInstruction, messages, studentNames: await studentNamesToHide() });
  const result = await getAdapter(resolvedProvider).generateStream(
    {
      apiKey,
      model: usedModel,
      ...request,
      temperature,
      maxTokens,
    },
    (chunk) => onText(chunk, (text) => restore({ text }).text)
  );
  return withResultCost(restore(result), resolvedProvider, usedModel);
};

/**
 * 사용 가능한 모델 목록 조회
 * @returns {Promise<Array<{name: string, displayName: string}>>}
 */
export const listProviderModels = async ({ provider, apiKey }) =>
  getAdapter(provider).listModels({ apiKey });
