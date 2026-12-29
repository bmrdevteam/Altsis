/**
 * 학교 맥락 HTTP(#878). 학교는 쿼리 school로 받고, 권한은 서비스가 소속·학교 관리자로 판정한다.
 */

import { toPublicAlterError } from "../alter/core/errors.js";
import { logger } from "../log/logger.js";
import {
  canWriteSchoolMemory,
  createSchoolMemory,
  deleteSchoolMemory,
  listSchoolMemories,
  SCHOOL_MEMORY_LIMITS,
  updateSchoolMemory,
} from "../services/alterSchoolMemories.js";

const sendError = (res, err) => {
  const pub = toPublicAlterError(err);
  if (pub.status >= 500) logger.error(`alter school memory: ${err?.message}`);
  return res.status(pub.status).send({ code: pub.code, message: pub.message });
};

const base = (req) => ({
  academyId: req.user.academyId,
  user: req.user,
  schoolId: String(req.query?.school || req.body?.school || ""),
});

const handle = (fn) => async (req, res) => {
  try {
    return res.status(200).send((await fn(req)) || {});
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route GET /ai/alter/school-memories?school= */
export const list = handle(async (req) => {
  const args = base(req);
  const memories = await listSchoolMemories(args);
  return { memories, canWrite: canWriteSchoolMemory(req.user, args.schoolId), limits: SCHOOL_MEMORY_LIMITS };
});

/** @route POST /ai/alter/school-memories?school=  body: { content } */
export const create = handle(async (req) => ({
  memory: await createSchoolMemory({ ...base(req), content: req.body?.content }),
}));

/** @route PUT /ai/alter/school-memories/:id?school=  body: { content } */
export const update = handle(async (req) => ({
  memory: await updateSchoolMemory({ ...base(req), id: req.params.id, content: req.body?.content }),
}));

/** @route DELETE /ai/alter/school-memories/:id?school= */
export const remove = handle(async (req) => {
  await deleteSchoolMemory({ ...base(req), id: req.params.id });
});
