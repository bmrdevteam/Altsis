/**
 * 그림을 만드는 AI의 설정. 글을 쓰는 AI(aiProvider)와 따로 고르고 키도 따로 둔다. Claude처럼 그림을 만들지 못하는
 * 제공자를 쓰는 학원도 그림을 만들 수 있게 하려는 것이다(2026-12-26 사용자).
 *
 * 자체 키 학원은 학원 문서에, 소유자 기본 키는 플랫폼 설정에 같은 이름의 칸(aiImageProvider·aiImageApiKey)으로 둔다.
 * - 고르지 않았으면(빈 값) 글 AI가 그림도 만들 수 있을 때 그 키를 그대로 쓴다.
 * - 글 AI와 같은 제공자를 고르면 키를 따로 넣지 않아도 된다.
 * - "none"이면 그림을 만들지 않는다.
 */
import { aiModelName } from "../constants/aiModelNames.js";
import { listProviderModels } from "./aiProvider.js";
import { maskSecret } from "./platformSettings.js";

export const IMAGE_PROVIDERS = Object.freeze(["gemini", "openai"]);
export const NO_IMAGE_PROVIDER = "none";

const NOT_SET = Object.freeze({ provider: "", apiKey: "" });

/**
 * 그림을 만들 때 쓸 제공자와 키. 쓸 수 없으면 apiKey가 빈 글이다.
 * @param {{ aiProvider?: string, aiApiKey?: string, aiImageProvider?: string, aiImageApiKey?: string }|null|undefined} ai
 * @returns {{ provider: string, apiKey: string }}
 */
export const imageCredentials = (ai) => {
  const provider = ai?.aiImageProvider || ai?.aiProvider;
  if (!IMAGE_PROVIDERS.includes(provider)) return NOT_SET;
  const textKey = provider === ai.aiProvider ? ai.aiApiKey : "";
  return { provider, apiKey: ai.aiImageApiKey || textKey || "" };
};

/** 설정 화면에 보낼 값. 키는 앞뒤 몇 글자만 싣는다. */
export const imageSettingView = (ai) => {
  const { provider, apiKey } = imageCredentials(ai);
  return {
    selected: provider || NO_IMAGE_PROVIDER,
    ready: Boolean(apiKey),
    apiKeyHint: maskSecret(ai?.aiImageApiKey),
    /** 키를 따로 넣지 않아도 되는 제공자(글 AI와 같은 회사). 없으면 null */
    sharedProvider: IMAGE_PROVIDERS.includes(ai?.aiProvider) && ai?.aiApiKey ? ai.aiProvider : null,
    /** 글을 쓰는 모델의 이름(같은 목록의 첫 줄에 보인다) */
    textName: ai?.aiModel ? aiModelName(ai.aiModel) : "",
  };
};

const REFUSED = [400, 401, 403];

/**
 * 저장할 칸을 정한다. 새 키는 그 제공자의 모델 목록을 읽어 확인한다.
 * @returns {Promise<{ set: { aiImageProvider: string, aiImageApiKey?: string }, dropKey: boolean }|{ error: string }>}
 *   dropKey: 저장된 그림용 키를 지운다. error: PROVIDER_INVALID | APIKEY_REQUIRED | AI_INVALID_API_KEY
 */
export const planImageSetting = async (ai, { provider, apiKey } = {}, { listModels = listProviderModels } = {}) => {
  if (provider === NO_IMAGE_PROVIDER) return { set: { aiImageProvider: provider }, dropKey: true };
  if (!IMAGE_PROVIDERS.includes(provider)) return { error: "PROVIDER_INVALID" };
  const newKey = typeof apiKey === "string" ? apiKey.trim() : "";
  if (newKey) {
    try {
      await listModels({ provider, apiKey: newKey });
    } catch (err) {
      if (REFUSED.includes(err?.status)) return { error: "AI_INVALID_API_KEY" };
      throw err;
    }
    return { set: { aiImageProvider: provider, aiImageApiKey: newKey }, dropKey: false };
  }
  if (ai?.aiImageApiKey && ai.aiImageProvider === provider) return { set: { aiImageProvider: provider }, dropKey: false };
  if (ai?.aiApiKey && ai.aiProvider === provider) return { set: { aiImageProvider: provider }, dropKey: true };
  return { error: "APIKEY_REQUIRED" };
};
