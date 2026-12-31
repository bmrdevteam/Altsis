/**
 * PlatformAPI namespace
 * @namespace APIs.PlatformAPI
 * @description 소유자 기본 AI 모델·기본 메일 설정. 모두 owner 전용.
 */
import { logger } from "../log/logger.js";
import { FIELD_INVALID, FIELD_REQUIRED } from "../messages/index.js";
import {
  getPlatformSettings,
  platformPublicView,
  savePlatformAi,
  savePlatformSmtp,
} from "../services/platformSettings.js";
import {
  isValidProvider,
  listProviderModels,
  pickPreferredModel,
  resolveModel,
} from "../services/aiProvider.js";
import {
  parseSmtpInput,
  resolveRecipientEmail,
  sendPlatformTestEmail,
} from "../services/notificationEmail.js";
import { moveChangeDay } from "../services/serviceKeys/index.js";
import { localeOfUser } from "../services/creatorLocale.js";

const SERVER_ERROR = "서버 오류가 발생했습니다.";

/**
 * 키로 모델 목록을 읽고, 저장할 모델을 사용 가능한 것으로 맞춘다.
 * 키가 틀리면 err.status(401/403)를 그대로 올린다.
 * @returns {Promise<{ models: Array, model: string }>}
 */
const syncPlatformModel = async ({ provider, apiKey, model }) => {
  const models = await listProviderModels({ provider, apiKey });
  const preferred = pickPreferredModel(models, model);
  return { models, model: preferred || model || resolveModel(provider) };
};

const isAuthError = (err) => err?.status === 401 || err?.status === 403;

/**
 * @memberof APIs.PlatformAPI
 * @function RPlatformSettings API
 * @description GET /platform/settings — 기본 AI·메일 설정 (비밀값 마스킹)
 */
export const getSettings = async (req, res) => {
  try {
    const settings = await getPlatformSettings();
    return res.status(200).send(platformPublicView(settings));
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: SERVER_ERROR });
  }
};

/**
 * @memberof APIs.PlatformAPI
 * @function UPlatformAi API
 * @description PUT /platform/ai — 기본 AI 제공자·키·모델 저장/삭제
 *
 * @param {Object} req.body
 * @param {"openai"|"anthropic"|"gemini"} [req.body.provider]
 * @param {string} [req.body.apiKey] - 바꿀 때만
 * @param {string} [req.body.model]
 * @param {boolean} [req.body.clear] - 키 삭제
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 400    | PROVIDER_INVALID | 지원하지 않는 제공자  |
 * | 400    | APIKEY_REQUIRED | 저장된 키도 새 키도 없음  |
 * | 400    | AI_INVALID_API_KEY | 제공자가 키를 거부함  |
 */
export const updateAi = async (req, res) => {
  try {
    if (req.body.clear === true) {
      const saved = await savePlatformAi({ clear: true });
      return res.status(200).send({ ...platformPublicView(saved), models: [] });
    }

    const current = await getPlatformSettings();
    const provider = req.body.provider ?? current.aiProvider;
    if (!isValidProvider(provider)) {
      return res.status(400).send({ message: FIELD_INVALID("provider") });
    }
    const newKey =
      typeof req.body.apiKey === "string" ? req.body.apiKey.trim() : "";
    // 제공자를 바꾸면 기존 키는 쓸 수 없으므로 새 키가 필요하다.
    const providerChanged = provider !== current.aiProvider;
    const apiKey = newKey || (providerChanged ? "" : current.aiApiKey);
    if (!apiKey) {
      return res.status(400).send({ message: FIELD_REQUIRED("apiKey") });
    }
    const requestedModel =
      typeof req.body.model === "string" && req.body.model.trim()
        ? req.body.model.trim()
        : providerChanged
          ? ""
          : current.aiModel;

    let synced;
    try {
      synced = await syncPlatformModel({
        provider,
        apiKey,
        model: requestedModel,
      });
    } catch (err) {
      if (isAuthError(err)) {
        return res.status(400).send({ message: "AI_INVALID_API_KEY" });
      }
      throw err;
    }

    const saved = await savePlatformAi({
      provider,
      apiKey: newKey || undefined,
      model: synced.model,
    });
    if (newKey) await moveChangeDay("ai");
    return res.status(200).send({
      ...platformPublicView(saved),
      models: synced.models,
      modelAdjusted: !!requestedModel && synced.model !== requestedModel,
    });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: SERVER_ERROR });
  }
};

/**
 * @memberof APIs.PlatformAPI
 * @function RPlatformAiModels API
 * @description GET /platform/ai/models — 저장된 기본 키로 사용 가능한 모델 목록
 */
export const listAiModels = async (req, res) => {
  try {
    const current = await getPlatformSettings();
    if (!current.aiApiKey) {
      return res.status(200).send({ models: [] });
    }
    const models = await listProviderModels({
      provider: current.aiProvider,
      apiKey: current.aiApiKey,
    });
    return res.status(200).send({ models });
  } catch (err) {
    if (isAuthError(err)) {
      return res
        .status(200)
        .send({ models: [], error: "AI_INVALID_API_KEY" });
    }
    logger.error(err.message);
    return res.status(500).send({ message: SERVER_ERROR });
  }
};

/**
 * @memberof APIs.PlatformAPI
 * @function UPlatformEmailSmtp API
 * @description PUT /platform/email-smtp — 기본 메일 서버 저장/삭제 (비워 둔 항목은 유지)
 */
export const updateEmailSmtp = async (req, res) => {
  try {
    if (req.body.clear === true) {
      const saved = await savePlatformSmtp(null);
      return res.status(200).send(platformPublicView(saved));
    }
    const current = await getPlatformSettings();
    const parsed = parseSmtpInput(req.body, current.emailSmtp || {});
    if (parsed.error) {
      return res.status(400).send({ message: parsed.error });
    }
    const saved = await savePlatformSmtp(parsed.smtp);
    return res.status(200).send(platformPublicView(saved));
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: SERVER_ERROR });
  }
};

/**
 * @memberof APIs.PlatformAPI
 * @function CPlatformEmailSmtpTest API
 * @description POST /platform/email-smtp/test — 소유자 메일로 테스트 1통
 */
export const testEmailSmtp = async (req, res) => {
  try {
    const to = resolveRecipientEmail(req.user);
    if (!to) {
      return res.status(400).send({ message: "EMAIL_ADDRESS_MISSING" });
    }
    const current = await getPlatformSettings();
    await sendPlatformTestEmail(current.emailSmtp, to, await localeOfUser(req.user));
    return res.status(200).send({ sent: true, to });
  } catch (err) {
    if (
      ["EMAIL_SMTP_NOT_CONFIGURED", "EMAIL_ADDRESS_MISSING"].includes(
        err.message
      )
    ) {
      return res.status(400).send({ message: err.message });
    }
    logger.error(err.message);
    return res.status(500).send({ message: "EMAIL_SEND_FAILED" });
  }
};
