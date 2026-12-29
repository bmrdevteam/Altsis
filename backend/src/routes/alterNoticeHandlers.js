/**
 * 알림의 Alter 제안(services/alterNoticeSuggest.js) HTTP. 로그인한 본인의 알림만 다룬다.
 */
import { toPublicAlterError } from "../alter/core/errors.js";
import { listNoticeSuggestions, startNoticeSuggestion } from "../services/alterNoticeSuggest.js";
import { logger } from "../log/logger.js";

const sendError = (res, err) => {
  const pub = toPublicAlterError(err);
  if (pub.status >= 500) logger.error(`alter notice suggestion: ${err?.message}`);
  return res.status(pub.status).send({ code: pub.code, message: pub.message });
};

/**
 * 알림 id마다의 제안. 여기서 Alter를 쓸 수 없는 사람이면 오류가 아니라 빈 목록이다(알림 목록은 그대로 보인다).
 * @route GET /ai/alter/notice-suggestions?season=
 */
export const list = async (req, res) => {
  try {
    const suggestions = await listNoticeSuggestions({ academyId: req.user.academyId, user: req.user, seasonId: String(req.query?.season || "") });
    return res.status(200).send({ suggestions });
  } catch (err) {
    if (toPublicAlterError(err).status < 500) return res.status(200).send({ suggestions: {} });
    return sendError(res, err);
  }
};

/** @route POST /ai/alter/notice-suggestions/:id */
export const start = async (req, res) => {
  try {
    const { conversationId } = await startNoticeSuggestion({
      academyId: req.user.academyId,
      user: req.user,
      seasonId: String(req.body?.season || ""),
      notificationId: req.params.id,
      label: typeof req.body?.label === "string" ? req.body.label : "",
    });
    return res.status(200).send({ conversationId });
  } catch (err) {
    return sendError(res, err);
  }
};
