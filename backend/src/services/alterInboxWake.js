/**
 * 요청함 깨우기와 사람별 설정(#2179 후속).
 *
 * 기준 에이전트 셋(2026-12-19 사용자 결정): 피클은 MCP 요청함 변화(version)를 보고, 그록봇은 루틴 웹훅으로 깨운다
 * (docs.grok.com/grok-bot/routine-triggers: POST + Bearer 키, JSON 본문이 그 실행에 들어간다). 제미나이는 나중 단계.
 *
 * 웹훅 본문에는 요청 id, 종류, 요청 한 건 페이지 주소를 싣는다(2026-12-19 사용자 결정: 피클·그록봇에 MCP가 없어
 * 페이지로 읽고 돌려준다). 페이지 주소로는 가린 요청 글을 읽고 초안을 돌려줄 수만 있고, 초안은 선생님이 확인해야 저장된다.
 * 메일로 알리기(제미나이 앱처럼 메일을 지켜보는 앱)는 services/alterInboxMail.js가 맡는다.
 * 보내는 곳은 utils/safeHttp.js(https, 공개 주소만, 넘겨주기 안 따라감)로만 간다. 키는 utils/secretBox.js로 감싸 둔다.
 */
import { AlterError } from "../alter/core/errors.js";
import { AlterInboxSetting } from "../models/index.js";
import { checkPublicHttpsUrl, safeHttpsPost } from "../utils/safeHttp.js";
import { openSecret, sealSecret } from "../utils/secretBox.js";
import { logger } from "../log/logger.js";
import { noteWake, readInboxSetting } from "./alterInbox.js";
import { sendInboxMail } from "./alterInboxMail.js";

/** 다시 보내는 간격(첫 시도 뒤). 410이면 그만둔다. */
export const WAKE_RETRY_MS = Object.freeze([5000, 30000]);
const KEY_MAX = 512;

/** 화면에 보낼 설정(키는 있다는 사실만). */
export const publicInboxSetting = (row) => ({
  enabled: row?.enabled === true,
  emailNotify: row?.emailNotify === true,
  webhookUrl: row?.webhookUrl || "",
  hasWebhookKey: Boolean(row?.webhookKey),
  version: Number(row?.version || 0),
  lastWake: row?.lastWake?.at ? { at: row.lastWake.at, status: row.lastWake.status || "" } : null,
});

/**
 * 설정을 바꾼다. webhookKey는 새로 줄 때만 바꾸고(빈 값이면 그대로), clearWebhook이면 주소와 키를 지운다.
 */
export const saveInboxSetting = async (academyId, user, body = {}) => {
  const set = {};
  if (typeof body.enabled === "boolean") set.enabled = body.enabled;
  if (typeof body.emailNotify === "boolean") set.emailNotify = body.emailNotify;
  if (body.clearWebhook === true) {
    set.webhookUrl = "";
    set.webhookKey = "";
  } else {
    if (typeof body.webhookUrl === "string") {
      const raw = body.webhookUrl.trim();
      if (raw) {
        const checked = checkPublicHttpsUrl(raw);
        if (checked.error) throw new AlterError("INVALID_INPUT", 400, "웹훅 주소는 공개된 https 주소여야 합니다.");
        set.webhookUrl = checked.url.toString();
      } else set.webhookUrl = "";
    }
    if (typeof body.webhookKey === "string" && body.webhookKey.trim()) {
      const key = body.webhookKey.trim();
      if (key.length > KEY_MAX) throw new AlterError("INVALID_INPUT", 400, "웹훅 키가 너무 깁니다.");
      set.webhookKey = sealSecret(key);
    }
  }
  const row = await AlterInboxSetting(academyId).findOneAndUpdate(
    { user: user._id },
    { $set: set },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean();
  return publicInboxSetting(row);
};

/** 웹훅 한 번. 본문은 요청 id·종류·요청 페이지 주소. */
export const postWake = async ({ url, key }, { requestId, kind, pageUrl = "" }, post = safeHttpsPost) => {
  const res = await post(url, {
    headers: { "Content-Type": "application/json", ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({ source: "altsis", event: "inbox.request.created", requestId, kind, ...(pageUrl ? { pageUrl } : {}) }),
    timeoutMs: 10000,
    maxBytes: 16 * 1024,
  });
  return res.status;
};

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/**
 * 웹훅이 있으면 깨운다. 기다리지 않게 부르는 쪽은 결과를 await하지 않아도 된다(실패는 기록만).
 * @returns {Promise<string>} sent | none | failed | gone
 */
export const wakeAgent = async (academyId, userId, { requestId, kind, pageUrl = "" }, deps = {}) => {
  const setting = deps.setting !== undefined ? deps.setting : await readInboxSetting(academyId, userId);
  if (!setting?.webhookUrl) return "none";
  const target = { url: setting.webhookUrl, key: openSecret(setting.webhookKey || "") };
  const waits = deps.retryMs || WAKE_RETRY_MS;
  let status = "failed";
  for (let i = 0; i <= waits.length; i += 1) {
    try {
      const code = await postWake(target, { requestId, kind, pageUrl }, deps.post);
      if (code >= 200 && code < 300) {
        status = "sent";
        break;
      }
      if (code === 410) {
        status = "gone";
        break;
      }
    } catch (err) {
      logger.warn(`inbox wake: ${err?.code || err?.name || "error"}`);
    }
    if (i < waits.length) await (deps.sleep || sleep)(waits[i]);
  }
  await (deps.noteWake || noteWake)(academyId, userId, requestId, status).catch(() => {});
  return status;
};

/**
 * 새 요청을 알린다: 웹훅이 있으면 깨우고, 메일로 알리기가 켜져 있으면 본인 메일로 보낸다. 실패는 기록만 한다.
 * @param {{ requestId: string, kind: string, title: string, brief: string, pageUrl: string }} request
 */
export const notifyNewRequest = async (academyId, userId, request, deps = {}) => {
  const setting = deps.setting !== undefined ? deps.setting : await readInboxSetting(academyId, userId);
  const webhook = await wakeAgent(academyId, userId, request, { ...deps, setting });
  let mail = "off";
  if (setting?.emailNotify === true) {
    mail = await (deps.sendInboxMail || sendInboxMail)(academyId, userId, { ...request, url: request.pageUrl })
      .then((out) => (out.sent ? "sent" : out.reason || "skipped"))
      .catch((err) => {
        logger.warn(`inbox mail: ${err?.code || err?.name || "error"}`);
        return "failed";
      });
    await (deps.noteWake || noteWake)(academyId, userId, request.requestId, `mail:${mail}`).catch(() => {});
  }
  return { webhook, mail };
};
