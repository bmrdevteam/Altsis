/**
 * Alter 기억 HTTP. 로그인한 본인 기억만 다룬다. 업무 로직은 services/alterMemories.js에 있다.
 */

import { toPublicAlterError } from "../alter/core/errors.js";
import { logger } from "../log/logger.js";
import {
  assertMemoryAuthor,
  createMemory,
  deleteAllMemories,
  deleteMemory,
  listMemories,
  MEMORY_LIMITS,
  updateMemory,
} from "../services/alterMemories.js";

const sendError = (res, err) => {
  const pub = toPublicAlterError(err);
  if (pub.status >= 500) logger.error(`alter memory: ${err?.message}`);
  return res.status(pub.status).send({ code: pub.code, message: pub.message });
};

const owner = (req) => ({ academyId: req.user.academyId, userId: req.user._id });

/** @route GET /ai/alter/memories */
export const list = async (req, res) => {
  try {
    const memories = await listMemories(owner(req));
    return res.status(200).send({ memories, limits: MEMORY_LIMITS });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route POST /ai/alter/memories  body: { content, kind }. 학교는 요청 값으로 받지 않는다. */
export const create = async (req, res) => {
  try {
    await assertMemoryAuthor({ academyId: req.user.academyId, user: req.user });
    const memory = await createMemory({
      academyId: req.user.academyId,
      user: req.user,
      kind: req.body?.kind,
      content: req.body?.content,
      source: "user",
    });
    return res.status(200).send({ memory });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route PUT /ai/alter/memories/:id  body: { content, kind } */
export const update = async (req, res) => {
  try {
    await assertMemoryAuthor({ academyId: req.user.academyId, user: req.user });
    const memory = await updateMemory({
      ...owner(req),
      id: req.params.id,
      content: req.body?.content,
      kind: req.body?.kind,
    });
    return res.status(200).send({ memory });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route DELETE /ai/alter/memories/:id */
export const remove = async (req, res) => {
  try {
    await deleteMemory({ ...owner(req), id: req.params.id });
    return res.status(200).send({});
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route DELETE /ai/alter/memories */
export const removeAll = async (req, res) => {
  try {
    const deleted = await deleteAllMemories(owner(req));
    return res.status(200).send({ deleted });
  } catch (err) {
    return sendError(res, err);
  }
};
