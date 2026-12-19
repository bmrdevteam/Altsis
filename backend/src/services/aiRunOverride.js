/**
 * 서버 측정 한 회차에만 쓰는 AI 덮어쓰기(모델·추론 강도).
 *
 * 측정 회차(alter/eval/live/serverLiveRun.js)가 턴을 withAiRunOverride로 감싸면, 그 턴 안의 모든 모델 호출
 * (첫 판단·도구 고리·결과 확인·초안 검토·문서 실행기)이 같은 모델과 같은 추론 강도로 돈다. 측정 밖에서는 비어 있어
 * 아무것도 바꾸지 않는다. AsyncLocalStorage라 Alter 전체에 인자를 늘어놓지 않는다.
 *
 * 2026-12-18 사용자: "gpt 6 luna를 주력으로 사용하는데 추론 강도를 조절하는게 의미가 있을까?", "강도별로 재 봐 줘".
 * 그때 코드는 gpt-6-luna의 모든 호출에 reasoning_effort "low"를 한 값으로 보냈다(services/aiProvider.js
 * openaiReasoningEffort). 학원 설정을 바꾸지 않고 강도만 바꿔 같은 문제를 재려고 둔다.
 *
 * tools(native|fence): Gemini 도구 방식(alter/providers/gemini.js geminiToolMode). #2179에서 두 방식을 같은 문제로 견주어
 * 기본을 정하자고 했는데, 그때는 서버 환경 변수 ALTER_GEMINI_TOOLS로만 바꿀 수 있어 서버 전체가 함께 바뀌었다.
 * 회차마다 정하면 시험 서버 설정을 건드리지 않고 같은 날 두 방식을 잴 수 있다.
 */
import { AsyncLocalStorage } from "node:async_hooks";

/** OpenAI reasoning_effort로 보낼 수 있는 값(모델마다 받는 값은 다르다. 안 받으면 측정이 오류로 드러난다). */
export const REASONING_EFFORTS = Object.freeze(["none", "minimal", "low", "medium", "high", "xhigh", "max"]);
/** Gemini 도구 방식(alter/providers/gemini.js). */
export const GEMINI_TOOL_MODES = Object.freeze(["native", "fence"]);
/** 초안 스킬 모델 등급(services/aiModelTier.js). upper면 그 회차에서 upper로 선언한 스킬이 학원 모델의 승급 모델로 돈다.
 * upper=<모델>: 승급 후보를 그 회차에만 정한다(관문 측정용, 학원 모델과 같은 공급자일 때만 쓴다). */
export const RUN_TIERS = Object.freeze(["upper"]);
const MODEL_RE = /^[a-z0-9][a-z0-9._:-]{1,80}$/i;

const store = new AsyncLocalStorage();

export class AiRunOverrideError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

/** 요청의 model·effort·tools·tier·upper를 검사해 덮어쓰기 값으로. 모두 비면 null. */
export const parseAiRunOverride = (input = {}) => {
  const out = {};
  const effort = String(input?.effort || "").trim().toLowerCase();
  if (effort) {
    if (!REASONING_EFFORTS.includes(effort)) throw new AiRunOverrideError("EFFORT_INVALID");
    out.effort = effort;
  }
  const tools = String(input?.tools || "").trim().toLowerCase();
  if (tools) {
    if (!GEMINI_TOOL_MODES.includes(tools)) throw new AiRunOverrideError("TOOLS_INVALID");
    out.tools = tools;
  }
  const tier = String(input?.tier || "").trim().toLowerCase();
  if (tier) {
    if (!RUN_TIERS.includes(tier)) throw new AiRunOverrideError("TIER_INVALID");
    out.tier = tier;
  }
  const upper = String(input?.upper || "").trim();
  if (upper) {
    if (!MODEL_RE.test(upper)) throw new AiRunOverrideError("MODEL_INVALID");
    out.upper = upper;
  }
  const model = String(input?.model || "").trim();
  if (model) {
    if (!MODEL_RE.test(model)) throw new AiRunOverrideError("MODEL_INVALID");
    out.model = model;
  }
  return Object.keys(out).length ? out : null;
};

/**
 * fn을 덮어쓰기 안에서 부른다. 덮어쓰기가 없으면 그냥 부른다.
 * 덮어쓴 턴에서 제공자가 낸 오류는 providerErrors에 모은다(측정 요약이 「AI 생성 실패」 대신 까닭을 보이게).
 */
export const withAiRunOverride = (override, fn) =>
  override && (override.model || override.effort || override.tools || override.tier || override.upper) ? store.run({ ...override, providerErrors: [] }, fn) : fn();

/** 키 조각처럼 보이는 글은 가린다(요약이 공개 로그에 찍힌다). */
const maskSecrets = (text) => String(text || "").replace(/\b(sk|key|org|proj)-[A-Za-z0-9_*.-]+/gi, "$1-…");

/**
 * 제공자 HTTP 오류를 측정 턴에 적어 두고 그대로 돌려준다(aiProvider throwHttpError). 측정 밖에서는 아무것도 하지 않는다.
 * @template {Error & { status?: number, apiMessage?: string }} E
 * @param {E} err
 * @returns {E}
 */
export const noteRunError = (err) => {
  const list = store.getStore()?.providerErrors;
  if (list && list.length < 5) list.push(maskSecrets(`${err?.status || ""} ${err?.apiMessage || ""}`.trim()).slice(0, 200));
  return err;
};

/** 지금 턴의 덮어쓰기(측정 밖이면 null). */
export const aiRunOverride = () => store.getStore() || null;

/** Gemini 도구 방식: 측정이 정했으면 그 값(native|fence), 아니면 빈 글(환경 변수·기본을 따른다). */
export const runGeminiTools = () => aiRunOverride()?.tools || "";

/** OpenAI 추론 강도: 측정이 정했으면 그 값, 아니면 원래 고른 값. */
export const runEffortOr = (fallback) => aiRunOverride()?.effort || fallback;

/**
 * 제공자가 강도를 거절해 본문을 고쳐 다시 보내려 할 때(aiProvider openaiBodyForUnsupportedParams), 측정이 강도를 정했으면
 * 강도를 바꾸는 재시도는 하지 않는다. 조용히 다른 강도로 잰 결과가 강도 비교에 섞이지 않게 오류로 드러낸다.
 */
export const keepRunEffort = (current, retried) => {
  if (!aiRunOverride()?.effort || !retried) return retried;
  return retried.reasoning_effort === current?.reasoning_effort ? retried : null;
};

/** 모델 이름으로 제공자를 짐작한다(측정 덮어쓰기에서만). */
export const providerOfModel = (model) => {
  const id = String(model || "");
  if (/^(gpt-|o[1-9]|chatgpt)/i.test(id)) return "openai";
  if (/^claude/i.test(id)) return "anthropic";
  if (/^gemini/i.test(id)) return "gemini";
  return "";
};

/**
 * 측정이 모델을 정했을 때 쓸 키: 그 모델의 제공자 키를 학원 자체 키, 다음 소유자 기본 키에서 찾는다.
 * 둘 다 없으면 null(측정을 시작하지 않는다). 학원에 저장된 설정은 바꾸지 않는다.
 * @returns {{ source: "academy"|"platform", apiKey: string, provider: string, model: string }|null}
 */
export const credentialsForRunModel = (academy, platform, model) => {
  const provider = providerOfModel(model);
  if (!provider) return null;
  if (academy?.aiApiKey && academy.aiProvider === provider) return { source: "academy", apiKey: academy.aiApiKey, provider, model };
  if (platform?.aiApiKey && platform.aiProvider === provider) return { source: "platform", apiKey: platform.aiApiKey, provider, model };
  return null;
};
