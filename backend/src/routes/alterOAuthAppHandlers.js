/**
 * 설정 「AI 앱 연결」의 연결된 앱(OAuth) 보기·끊기. 업무 로직은 services/alterOAuthGrants.js에 있다.
 */
import { toPublicAlterError } from "../alter/core/errors.js";
import { logger } from "../log/logger.js";
import { recordAlterAudit } from "../services/alterAudit.js";
import { OAUTH_LIMITS } from "../services/alterOAuthCore.js";
import { disconnectOAuthApp, listOAuthApps } from "../services/alterOAuthGrants.js";

const sendError = (res, err) => {
  const pub = toPublicAlterError(err);
  if (pub.status >= 500) logger.error(`alter oauth apps: ${err?.message}`);
  return res.status(pub.status).send({ code: pub.code, message: pub.message });
};

/** @route GET /ai/alter/oauth-apps */
export const list = async (req, res) => {
  try {
    const apps = await listOAuthApps({ academyId: req.user.academyId, user: req.user });
    return res.status(200).send({
      apps,
      limits: { perUser: OAUTH_LIMITS.perUser, grantDays: OAUTH_LIMITS.grantDays, refreshDays: OAUTH_LIMITS.refreshDays },
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route DELETE /ai/alter/oauth-apps/:id — 그 앱의 접근·리프레시 토큰이 함께 끊긴다. */
export const remove = async (req, res) => {
  try {
    const item = await disconnectOAuthApp({ academyId: req.user.academyId, user: req.user, id: req.params.id });
    await recordAlterAudit({
      academyId: req.user.academyId,
      userId: String(req.user._id),
      role: String(req.user.auth || "member"),
      skillId: "mcp:oauth-disconnect",
      kind: "read",
      decision: "execute",
      reasonCode: "MCP_OAUTH",
    }).catch((err) => logger.warn(`oauth audit: ${err?.message || err}`));
    return res.status(200).send({ item });
  } catch (err) {
    return sendError(res, err);
  }
};
