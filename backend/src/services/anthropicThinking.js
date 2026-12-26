/**
 * 생각하는 Claude 모델(5 세대부터: Haiku 5.5·Sonnet 5·Opus 5 …)의 생각을 다룬다. aiProvider.js(Anthropic)가 부른다.
 *
 * 이 모델들은 따로 끄지 않으면 늘 생각한다. 그런데 도구 결과를 붙여 다시 부를 때 앞 걸음의 thinking 블록을 버려, 걸음마다
 * 처음부터 다시 생각했다. 블록을 첫 도구 호출의 signature(Gemini thoughtSignature·openaiResponses.js와 같은 칸)에 실어
 * 같은 모델의 다음 걸음에 그대로 돌려준다.
 * 도구 고리는 걸음마다 도구 목록과 안내를 바꾼다(alterLiveTools.js). 그러면 앞 생각이 그 대화의 것이 아니라고 거절될 수 있어
 * drop_block으로 맞지 않는 블록만 버리게 한다.
 */
import { isUpperModel } from "../constants/aiUpperModels.js";
import { aiRunOverride } from "./aiRunOverride.js";

const THINKS_RE = /^claude-(?:fable|mythos|opus|sonnet|haiku)-[5-9]/i;
const BINDING_BETA = "thinking-binding-controls-2026-08-01";
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];

export const anthropicThinks = (model) => THINKS_RE.test(String(model || "").trim());

/** 고급 모델은 느려서 긴 문서·웹 앱 한 번이 기본 대기 시간(90초)을 넘긴다. 그 밖의 모델은 기본값. */
export const anthropicTimeoutMs = (model) => (isUpperModel("anthropic", model) ? 240_000 : undefined);

const isThinking = (block) => block?.type === "thinking" || block?.type === "redacted_thinking";

/** 응답의 thinking 블록을 signature 글로. 글이 비어 있어도 블록은 그대로 둔다. 없으면 "". */
export const packThinking = (model, content) => {
  const items = (Array.isArray(content) ? content : []).filter(isThinking);
  return items.length ? JSON.stringify({ model, items }) : "";
};

/** 같은 모델이 만든 블록만 되살린다. */
export const thinkingOf = (model, toolCalls) =>
  (Array.isArray(toolCalls) ? toolCalls : []).flatMap((call) => {
    if (!call?.signature) return [];
    try {
      const kept = JSON.parse(call.signature);
      return kept?.model === model && Array.isArray(kept.items) ? kept.items.filter(isThinking) : [];
    } catch (_) {
      return [];
    }
  });

const carriesThinking = (body) =>
  (body?.messages || []).some((message) => Array.isArray(message.content) && message.content.some(isThinking));

/** 측정이 정한 추론 강도와, 돌려주는 생각이 있을 때의 처리 방법을 본문에 넣는다. */
export const withAnthropicThinking = (body) => {
  if (!anthropicThinks(body?.model)) return body;
  const effort = aiRunOverride()?.effort;
  return {
    ...body,
    ...(EFFORTS.includes(effort) ? { output_config: { effort } } : {}),
    ...(carriesThinking(body) ? { thinking: { type: "adaptive", block_binding: { prefix_mismatch_behavior: "drop_block" } } } : {}),
  };
};

export const anthropicBetaHeaders = (body) => (body?.thinking?.block_binding ? { "anthropic-beta": BINDING_BETA } : {});

/** 400이 돌려준 생각 때문이면 생각을 뺀 본문. 아니면 null. */
export const anthropicBodyWithoutThinking = (body, err) => {
  if (err?.status !== 400 || !carriesThinking(body)) return null;
  if (!/thinking|block_binding|signature|anthropic-beta/i.test(String(err.apiMessage || err.message || ""))) return null;
  const { thinking: _dropped, ...rest } = body;
  return {
    ...rest,
    messages: body.messages.map((message) =>
      Array.isArray(message.content) ? { ...message, content: message.content.filter((block) => !isThinking(block)) } : message
    ),
  };
};
