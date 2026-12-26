/**
 * One-shot image generation for the academy's configured provider.
 * The scripted stand-in never calls the network. Keys stay in the request
 * header and are not copied into errors or logs.
 */

import { IMAGE_BYTES_MAX, IMAGE_SIZE, IMAGE_TIMEOUT_MS } from "../core/limits.js";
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
const GEMINI_IMAGE_MODEL = "gemini-2.5-flash-image";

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

const generateOpenAI = async ({ apiKey, prompt, alt, fetchImpl }) => {
  let missing = null;
  for (const model of OPENAI_IMAGE_MODELS) {
    let json;
    try {
      // eslint-disable-next-line no-await-in-loop
      json = await postJson(fetchImpl, "https://api.openai.com/v1/images/generations", {
        headers: { authorization: `Bearer ${apiKey}` },
        body: {
          model,
          prompt,
          n: 1,
          size: IMAGE_SIZE,
          output_format: "png",
        },
      });
    } catch (err) {
      if (err?.providerCode !== MODEL_MISSING) throw err;
      missing = err;
      continue;
    }
    const row = Array.isArray(json?.data) ? json.data[0] : null;
    if (!row?.b64_json) return failureFrom(200, json, row?.url ? "url_only" : "empty_image");
    return fromBytes(row.b64_json, "image/png", json?.usage, alt, { provider: "openai", model });
  }
  throw missing;
};

const generateGemini = async ({ apiKey, prompt, alt, fetchImpl }) => {
  const name = encodeURIComponent(GEMINI_IMAGE_MODEL);
  const json = await postJson(
    fetchImpl,
    `https://generativelanguage.googleapis.com/v1beta/models/${name}:generateContent`,
    {
      headers: { "x-goog-api-key": apiKey },
      body: {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ["IMAGE"] },
      },
    }
  );
  const parts = json?.candidates?.[0]?.content?.parts || [];
  const image = parts.find((part) => part?.inlineData?.data || part?.inline_data?.data);
  const b64 = image?.inlineData?.data || image?.inline_data?.data;
  const mimeType = image?.inlineData?.mimeType || image?.inline_data?.mime_type || "image/png";
  if (!b64) return failureFrom(200, json, "empty_image");
  return fromBytes(b64, mimeType, json?.usageMetadata, alt, { provider: "gemini", model: GEMINI_IMAGE_MODEL });
};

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
 * @param {{ provider?: string, apiKey?: string, prompt: string, alt?: string, fetchImpl?: Function }} req
 */
export const runProviderImage = async ({
  provider,
  apiKey,
  prompt,
  alt,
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
    return await generate({ apiKey, prompt, alt: caption, fetchImpl });
  } catch (err) {
    return failureFrom(err?.status, null, err?.providerCode);
  }
};
