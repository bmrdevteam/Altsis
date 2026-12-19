/**
 * Alter 웹 앱 학교 안 링크 HTTP(services/alterSharedApps.js). 로그인한 사람만 쓴다.
 */
import { toPublicAlterError } from "../alter/core/errors.js";
import { createSharedApp, openSharedApp, revokeSharedApp } from "../services/alterSharedApps.js";
import { logger } from "../log/logger.js";

const sendError = (res, err) => {
  const pub = toPublicAlterError(err);
  if (pub.status >= 500) logger.error(`alter shared app: ${err?.message}`);
  return res.status(pub.status).send({ code: pub.code, message: pub.message });
};

/** @route POST /ai/alter/shared-apps  body: { school, title, html } */
export const create = async (req, res) => {
  try {
    const out = await createSharedApp({
      academyId: req.user.academyId,
      user: req.user,
      schoolId: req.body?.school,
      title: req.body?.title,
      html: req.body?.html,
    });
    return res.status(200).send(out);
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route GET /ai/alter/shared-apps/:id */
export const open = async (req, res) => {
  try {
    return res.status(200).send({ app: await openSharedApp({ academyId: req.user.academyId, user: req.user, id: req.params.id }) });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route DELETE /ai/alter/shared-apps/:id */
export const revoke = async (req, res) => {
  try {
    return res.status(200).send(await revokeSharedApp({ academyId: req.user.academyId, user: req.user, id: req.params.id }));
  } catch (err) {
    return sendError(res, err);
  }
};
