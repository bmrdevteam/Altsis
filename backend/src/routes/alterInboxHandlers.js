/**
 * Alter 요청함 HTTP(#2179 후속). 업무 로직은 services/alterInbox*.js에 있다.
 * - GET  /ai/alter/inbox?season=…            요청함 상태·내 설정·최근 요청
 * - PUT  /ai/alter/inbox/setting             켜기·웹훅 주소와 키
 * - GET  /ai/alter/inbox/handoff/:messageId  밖으로 나갈 요청 글 미리보기
 * - POST /ai/alter/inbox/handoff/:messageId  body { fingerprint } — 요청함에 넣고 웹훅이 있으면 깨운다
 * - POST /ai/alter/inbox/requests/:id/cancel 맡긴 요청 거두기
 */
import { toPublicAlterError } from "../alter/core/errors.js";
import { INBOX_KINDS } from "../alter/inbox/contract.js";
import { logger } from "../log/logger.js";
import { Academy } from "../models/index.js";
import { academyInboxOn, cancelInboxRequest, listInbox, readInboxSetting } from "../services/alterInbox.js";
import { previewHandoff, sendHandoff } from "../services/alterInboxHandoff.js";
import { notifyNewRequest, publicInboxSetting, saveInboxSetting } from "../services/alterInboxWake.js";

const sendError = (res, err) => {
  const pub = toPublicAlterError(err);
  if (pub.status >= 500) logger.error(`alter inbox: ${err?.message}`);
  return res.status(pub.status).send({ code: pub.code, message: pub.message });
};

/** @route GET /ai/alter/inbox */
export const overview = async (req, res) => {
  try {
    const academyId = req.user.academyId;
    const academy = await Academy.findOne({ academyId }).select("alterInboxEnabled alterMcpEnabled isActivated emailNotifyEnabled").lean();
    const [setting, inbox] = await Promise.all([
      readInboxSetting(academyId, req.user._id),
      listInbox(academyId, req.user, { seasonId: req.query?.season ? String(req.query.season) : undefined, includeDone: true, withPage: true }),
    ]);
    return res.status(200).send({
      academyOn: academyInboxOn(academy),
      mcpOn: academy?.alterMcpEnabled === true,
      // 학원 메일 알림이 꺼져 있으면 「메일로 알리기」를 켜도 메일이 나가지 않는다.
      mailOn: academy?.emailNotifyEnabled === true,
      setting: publicInboxSetting(setting),
      version: inbox.version,
      requests: inbox.requests,
      kinds: Object.entries(INBOX_KINDS).map(([kind, spec]) => ({ kind, label: spec.label })),
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route PUT /ai/alter/inbox/setting  body { enabled?, webhookUrl?, webhookKey?, clearWebhook? } */
export const updateSetting = async (req, res) => {
  try {
    const setting = await saveInboxSetting(req.user.academyId, req.user, req.body || {});
    return res.status(200).send({ setting });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route GET /ai/alter/inbox/handoff/:messageId */
export const preview = async (req, res) => {
  try {
    return res.status(200).send(await previewHandoff(req.user.academyId, req.user, req.params.messageId));
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route POST /ai/alter/inbox/handoff/:messageId */
export const send = async (req, res) => {
  try {
    const academyId = req.user.academyId;
    const out = await sendHandoff(academyId, req.user, req.params.messageId, req.body?.fingerprint);
    // 알리기는 기다리지 않는다(실패는 요청과 설정에 남는다): 웹훅(그록봇), 본인 메일(제미나이 앱처럼 메일을 지켜보는 앱).
    // 피클처럼 Altsis에 로그인해 요청함 화면을 여는 앱은 알림 없이 목록에서 요청 페이지를 연다.
    notifyNewRequest(academyId, req.user._id, out.notice).catch((err) =>
      logger.warn(`alter inbox notify: ${err?.code || err?.name || "error"}`)
    );
    return res.status(201).send({ request: out.request, version: out.version });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route POST /ai/alter/inbox/requests/:id/cancel */
export const cancel = async (req, res) => {
  try {
    const request = await cancelInboxRequest(req.user.academyId, req.user, req.params.id);
    return res.status(200).send({ request });
  } catch (err) {
    return sendError(res, err);
  }
};
