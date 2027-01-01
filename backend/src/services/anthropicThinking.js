/**
 * 생각하는 Claude 모델(5 세대부터: Haiku 5.5·Sonnet 5·Opus 5 …)의 생각을 다룬다. aiProvider.js(Anthropic)가 부른다.
 *
 * 이 모델들은 따로 끄지 않으면 늘 생각한다. 그런데 도구 결과를 붙여 다시 부를 때 앞 걸음의 thinking 블록을 버려, 걸음마다
 * 처음부터 다시 생각했다. 블록을 첫 도구 호출의 signature(Gemini thoughtSignature·openaiResponses.js와 같은 칸)에 실어
 * 같은 모델의 다음 걸음에 그대로 돌려준다.
 * 도구 고리는 걸음마다 도구 목록과 안내를 바꾼다(alterLiveTools.js). 그러면 앞 생각이 그 대화의 것이 아니라고 거절될 수 있어
 * drop_block으로 맞지 않는 블록만 버리게 한다.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { aiRunOverride } from "./aiRunOverride.js";

const THINKS_RE = /^claude-(?:fable|mythos|opus|sonnet|haiku)-[5-9]/i;
const BINDING_BETA = "thinking-binding-controls-2026-08-01";
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];

/**
 * 이 안의 호출은 더 깊이 생각한다(effort high). Alter 스킬이 교사가 쓸 글을 쓸 때만 켠다(alter/runners/chat/planTurn.js deepComplete).
 * 24업무를 가려 채점하니 기본(medium)보다 평균이 1.46에서 1.77로 올랐다(2027-01-01). 도구 고리까지 모두 켜면 한 턴이 8분을 넘겨
 * 글을 쓰는 호출에만 켠다. 생각하지 않는 모델과 다른 회사 모델에는 아무 영향이 없다.
 */
const depth = new AsyncLocalStorage();
const DEEP = "high";
export const withDeepThinking = (run) => depth.run(DEEP, run);

export const anthropicThinks = (model) => THINKS_RE.test(String(model || "").trim());

/** 생각에 따로 얹어 주는 출력 몫. 한도는 다 쓰지 않으면 비용이 없다. */
const THINKING_ROOM = 8192;

/**
 * 생각하는 모델의 출력 한도. 생각도 한도 안에서 나가 8192로는 4차시 수업안의 본문이 잘렸다(2026-12-27 측정: 세 번 모두 한도에 닿음).
 * 긴 글을 쓰는 부름(4096 이상)에는 생각 몫을 더하고, 짧은 판단은 4096까지만 올린다(연결 확인처럼 256 미만은 256).
 */
export const anthropicOutputCap = (maxTokens) =>
  maxTokens >= 4096 ? maxTokens + THINKING_ROOM : Math.max(maxTokens, maxTokens < 256 ? 256 : 4096);

/**
 * 한도에서 끊긴 응답은 마지막 도구 호출이 반쪽이다(끝나지 않은 칸이 빠진 채 온다). 그대로 실행하면 제목만 있는 문서나
 * 일부만 든 저장이 되므로 뺀다. 고리는 도구 없이 끊긴 턴으로 보고 다시 부르게 한다(alter/core/unbackedLookup.js cutOffCall).
 */
export const withoutCutCall = (data) => {
  const content = Array.isArray(data?.content) ? data.content : [];
  return data?.stop_reason === "max_tokens" && content.at(-1)?.type === "tool_use" ? content.slice(0, -1) : content;
};

/** 다 쓰지 못하고 끝난 까닭. 한도면 "length", 모델이 답하지 않았으면 "refusal"과 그 갈래(본문은 빈 글로 온다). */
export const anthropicFinish = (data) => {
  if (data?.stop_reason === "max_tokens") return { finish: "length" };
  return data?.stop_reason === "refusal" ? { finish: "refusal", refusal: String(data.stop_details?.category || "") } : {};
};

/** Haiku보다 큰 모델과 깊이 생각하는 호출은 느려서 긴 문서·웹 앱 한 번이 기본 대기 시간(90초)을 넘긴다. 나머지는 기본값. */
export const anthropicTimeoutMs = (model) => (depth.getStore() || /^claude-(?:fable|mythos|opus|sonnet)-/i.test(String(model || "")) ? 240_000 : undefined);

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
  const effort = aiRunOverride()?.effort || depth.getStore();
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
