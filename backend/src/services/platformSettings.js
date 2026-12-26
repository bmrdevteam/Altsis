/**
 * 소유자(플랫폼) 기본 AI·메일 설정
 * @namespace Services.PlatformSettingsService
 *
 * 비밀값(API 키·SMTP 비밀번호)은 서버 안에서만 쓰고, 응답에는 마스킹한 값만 보낸다.
 * AI 요청마다 루트 DB를 읽지 않도록 짧게 캐시하고, 저장하면 바로 비운다.
 */
import { PlatformSetting, PLATFORM_SETTING_KEY } from "../models/PlatformSetting.js";

/** 캐시 유지 시간 (ms). 여러 서버로 나뉘어 있어도 이 시간 안에 맞춰진다. */
export const PLATFORM_CACHE_TTL_MS = 30_000;

let cache = { value: null, expiresAt: 0 };

/** 저장 직후·테스트에서 캐시를 비운다. */
export const clearPlatformSettingsCache = () => {
  cache = { value: null, expiresAt: 0 };
};

/**
 * @param {string|undefined|null} key
 * @returns {string|null}
 */
export const maskSecret = (key) => {
  if (typeof key !== "string" || !key) return null;
  if (key.length <= 8) return "••••";
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
};

const trimString = (value) => (typeof value === "string" ? value.trim() : "");

/**
 * @param {object|null|undefined} smtp
 * @returns {boolean}
 */
export const isPlatformSmtpConfigured = (smtp) =>
  Boolean(trimString(smtp?.host) && trimString(smtp?.user) && smtp?.pass);

/**
 * 비밀값이 포함된 설정 (서버 내부 전용).
 * @returns {Promise<{ aiProvider: string, aiModel: string, aiApiKey: string, aiImageProvider: string, aiImageApiKey: string, emailSmtp: object|null }>}
 */
export const getPlatformSettings = async () => {
  const now = Date.now();
  if (cache.value && cache.expiresAt > now) return cache.value;

  const doc = await PlatformSetting.findOne({ key: PLATFORM_SETTING_KEY })
    .select("+aiApiKey +aiImageApiKey +emailSmtp")
    .lean();
  const value = {
    aiProvider: doc?.aiProvider || "openai",
    aiModel: doc?.aiModel || "",
    aiApiKey: doc?.aiApiKey || "",
    aiImageProvider: doc?.aiImageProvider || "",
    aiImageApiKey: doc?.aiImageApiKey || "",
    emailSmtp: doc?.emailSmtp || null,
  };
  cache = { value, expiresAt: now + PLATFORM_CACHE_TTL_MS };
  return value;
};

/**
 * 소유자 화면에 보낼 값 (비밀값 마스킹).
 * @param {Awaited<ReturnType<typeof getPlatformSettings>>} settings
 */
export const platformPublicView = (settings) => {
  const smtp = settings?.emailSmtp;
  const smtpConfigured = isPlatformSmtpConfigured(smtp);
  return {
    ai: {
      configured: !!settings?.aiApiKey,
      provider: settings?.aiProvider || "openai",
      model: settings?.aiModel || "",
      apiKeyHint: maskSecret(settings?.aiApiKey),
    },
    email: {
      configured: smtpConfigured,
      host: smtpConfigured ? trimString(smtp.host) : "",
      port: Number(smtp?.port) || 587,
      secure: smtp?.secure === true,
      user: smtpConfigured ? trimString(smtp.user) : "",
      from: smtpConfigured ? trimString(smtp.from) : "",
    },
  };
};

/**
 * 아카데미 관리자에게 보낼 값: 기본 제공 여부만 (키·계정은 보이지 않는다).
 * @param {Awaited<ReturnType<typeof getPlatformSettings>>} settings
 */
export const platformAvailabilityView = (settings) => ({
  ai: {
    available: !!settings?.aiApiKey,
    provider: settings?.aiApiKey ? settings.aiProvider : null,
    model: settings?.aiApiKey ? settings.aiModel || null : null,
  },
  email: { available: isPlatformSmtpConfigured(settings?.emailSmtp) },
});

const upsert = async (update) => {
  await PlatformSetting.updateOne(
    { key: PLATFORM_SETTING_KEY },
    { ...update, $setOnInsert: { key: PLATFORM_SETTING_KEY } },
    { upsert: true }
  );
  clearPlatformSettingsCache();
  return getPlatformSettings();
};

/**
 * @param {{ provider?: string, apiKey?: string, model?: string, clear?: boolean }} next
 */
export const savePlatformAi = async ({ provider, apiKey, model, clear }) => {
  if (clear) {
    return upsert({ $unset: { aiApiKey: 1 } });
  }
  const $set = {};
  if (provider) $set.aiProvider = provider;
  if (typeof model === "string") $set.aiModel = model.trim();
  if (typeof apiKey === "string" && apiKey.trim()) $set.aiApiKey = apiKey.trim();
  return upsert({ $set });
};

/**
 * 기본 그림 AI 저장. 저장할 칸은 services/aiImageSetting.js planImageSetting이 정한다.
 * @param {{ set: object, dropKey: boolean }} plan
 */
export const savePlatformImageAi = ({ set, dropKey }) =>
  upsert({ $set: set, ...(dropKey ? { $unset: { aiImageApiKey: 1 } } : {}) });

/**
 * @param {object|null} smtp - null이면 삭제
 */
export const savePlatformSmtp = async (smtp) => {
  if (!smtp) return upsert({ $unset: { emailSmtp: 1 } });
  return upsert({ $set: { emailSmtp: smtp } });
};
