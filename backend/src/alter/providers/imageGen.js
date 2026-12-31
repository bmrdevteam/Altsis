/**
 * One-shot image generation for the academy's image provider (services/aiImageSetting.js).
 * The scripted stand-in never calls the network. Keys stay in the request
 * header and are not copied into errors or logs.
 */

import { IMAGE_BYTES_MAX, IMAGE_TIMEOUT_MS } from "../core/limits.js";
import { imageRatio } from "../core/imageWords.js";
import { isScriptedDemoKey, scriptedStandInAllowed } from "./scripted.js";
import { normalizeUsage } from "./usage.js";
import { withCallCost } from "../../utils/aiCost.js";

export const SCRIPTED_IMAGE_URL = "https://example.com/generated/chart.png";
export const SCRIPTED_IMAGE_ALT = "생성된 차트";

/**
 * 계정마다 쓸 수 있는 이미지 모델이 다르고, 오래된 모델은 없어진다.
 * 앞에서부터 쓰고, 모델이 없다는 답이면 다음 모델로 한 번씩 다시 부른다.
 */
export const OPENAI_IMAGE_MODELS = Object.freeze(["gpt-image-2", "gpt-image-1"]);
/** 싼 모델부터. 2.5는 예전부터 쓰던 계정에서만 열릴 수 있어 마지막에 둔다. */
export const GEMINI_IMAGE_MODELS = Object.freeze(["gemini-3.1-flash-lite-image", "gemini-3.1-flash-image", "gemini-2.5-flash-image"]);
/** 품질을 맡기면(auto) 한 장 값이 몇 배씩 달라져 Alt를 정할 수 없다. */
const OPENAI_IMAGE_QUALITY = "medium";

const failed = (error = "PROVIDER_ERROR", extra = {}) => ({ ok: false, error, ...extra });

/** A short provider code. Messages, prompts, and signed URLs stay out. */
export const safeProviderCode = (value) => {
  const code = String(value || "").trim();
  return /^[A-Za-z0-9_.-]{1,64}$/.test(code) ? code : "";
};

/** 모델이 없거나 쓸 수 없다는 답. code가 invalid_value로만 오기도 한다. */
const MODEL_MISSING = "model_not_found";

const providerCodeFrom = (json) => {
  const error = json?.error;
  if (!error || typeof error !== "object") return "";
  // 그림 설명 탓으로 보이지 않게, 모델 칸이 틀렸다는 답은 모델 없음으로 맞춘다.
  if (error.param === "model") return MODEL_MISSING;
  return safeProviderCode(error.code) || safeProviderCode(error.status) || safeProviderCode(error.type);
};

const failureFrom = (status, json, fallback = "") => {
  const code = providerCodeFrom(json) || safeProviderCode(fallback);
  const http = Number(status) || 0;
  return failed("PROVIDER_ERROR", {
    ...(http >= 100 && http <= 599 ? { status: http } : {}),
    ...(code ? { providerCode: code } : {}),
  });
};

const clip = (value, max) => String(value || "").replace(/\s+/g, " ").trim().slice(0, max);

export const decodeImageBytes = (b64) => {
  const raw = String(b64 || "").trim();
  if (!raw || raw.length > IMAGE_BYTES_MAX * 2) return null;
  const bytes = Buffer.from(raw, "base64");
  if (!bytes.length || bytes.length > IMAGE_BYTES_MAX) return null;
  return bytes;
};

const postJson = async (fetchImpl, url, { headers, body }) => {
  const response = await fetchImpl(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
  });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch (_) {
    json = null;
  }
  if (!response.ok) {
    const err = new Error("image generation failed");
    err.status = Number(response.status) || 0;
    err.providerCode = providerCodeFrom(json);
    throw err;
  }
  if (!json) {
    const err = new Error("image generation failed");
    err.status = Number(response.status) || 0;
    err.providerCode = "empty_body";
    throw err;
  }
  return json;
};

/** model: 실제로 그린 모델. 사용 기록과 원가는 학원 모델이 아니라 이 이름으로 남긴다. */
const fromBytes = (b64, mimeType, usage, alt, { provider, model }) => {
  const bytes = decodeImageBytes(b64);
  if (!bytes) return failed("SIZE_CAP");
  return {
    ok: true,
    mimeType: mimeType || "image/png",
    bytes,
    alt,
    model,
    usage: withCallCost(normalizeUsage(usage), { provider, model, images: 1 }),
  };
};

/** 모델을 차례로 부른다. 모델이 없다는 답일 때만 다음 모델로 넘어간다. */
const withFirstModel = async (models, call) => {
  let missing = null;
  for (const model of models) {
    try {
      // eslint-disable-next-line no-await-in-loop
      return await call(model);
    } catch (err) {
      if (err?.providerCode !== MODEL_MISSING && err?.status !== 404) throw err;
      missing = err;
    }
  }
  throw missing;
};

const generateOpenAI = ({ apiKey, prompt, alt, ratio, fetchImpl }) =>
  withFirstModel(OPENAI_IMAGE_MODELS, async (model) => {
    const json = await postJson(fetchImpl, "https://api.openai.com/v1/images/generations", {
      headers: { authorization: `Bearer ${apiKey}` },
      body: { model, prompt, n: 1, size: imageRatio(ratio).openai, quality: OPENAI_IMAGE_QUALITY, output_format: "png" },
    });
    const row = Array.isArray(json?.data) ? json.data[0] : null;
    if (!row?.b64_json) return failureFrom(200, json, row?.url ? "url_only" : "empty_image");
    return fromBytes(row.b64_json, "image/png", json?.usage, alt, { provider: "openai", model });
  });

const generateGemini = ({ apiKey, prompt, alt, ratio, fetchImpl }) =>
  withFirstModel(GEMINI_IMAGE_MODELS, async (model) => {
    const json = await postJson(
      fetchImpl,
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        headers: { "x-goog-api-key": apiKey },
        body: {
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: imageRatio(ratio).gemini } },
        },
      }
    );
    const parts = json?.candidates?.[0]?.content?.parts || [];
    const image = parts.find((part) => part?.inlineData?.data || part?.inline_data?.data);
    const b64 = image?.inlineData?.data || image?.inline_data?.data;
    const mimeType = image?.inlineData?.mimeType || image?.inline_data?.mime_type || "image/png";
    if (!b64) return failureFrom(200, json, "empty_image");
    return fromBytes(b64, mimeType, json?.usageMetadata, alt, { provider: "gemini", model });
  });

const GENERATORS = {
  openai: generateOpenAI,
  gemini: generateGemini,
};

export const scriptedImage = (alt) => ({
  ok: true,
  scripted: true,
  url: SCRIPTED_IMAGE_URL,
  alt: alt || SCRIPTED_IMAGE_ALT,
  mimeType: "image/png",
  usage: { promptTokens: 12, candidatesTokens: 8, thoughtsTokens: 0, totalTokens: 20 },
});

/**
 * @param {{ provider?: string, apiKey?: string, prompt: string, alt?: string, ratio?: string, fetchImpl?: Function }} req
 */
export const runProviderImage = async ({
  provider,
  apiKey,
  prompt,
  alt,
  ratio,
  fetchImpl = fetch,
} = {}) => {
  const caption = clip(alt || prompt, 80) || SCRIPTED_IMAGE_ALT;
  if (scriptedStandInAllowed({ apiKey, provider })) {
    return scriptedImage(caption);
  }
  if (!apiKey || isScriptedDemoKey(apiKey)) return failed();
  const generate = GENERATORS[String(provider || "").trim()];
  if (!generate) return failed("UNSUPPORTED");
  try {
    return await generate({ apiKey, prompt, alt: caption, ratio, fetchImpl });
  } catch (err) {
    return failureFrom(err?.status, null, err?.providerCode);
  }
};

const FIRST_MODEL = { openai: OPENAI_IMAGE_MODELS[0], gemini: GEMINI_IMAGE_MODELS[0] };
/** 그 제공자에서 먼저 부르는 모델. 그리기 전에 한 장 값을 알릴 때 쓴다. */
export const firstImageModel = (provider) => FIRST_MODEL[String(provider || "").trim()] || "";
