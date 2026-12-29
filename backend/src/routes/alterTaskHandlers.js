/**
 * Alter "진행 중 작업"(#877) HTTP. 로그인한 본인 작업만 다룬다. 업무 로직은 alter/skills/taskActions.js에 있다.
 * 이어 하기는 따로 없다. 화면이 작업의 cardId를 POST /ai/alter 본문 resume에 실어 보내고, 그때 권한·학기·대화를 다시 본다.
 */

import { toPublicAlterError } from "../alter/core/errors.js";
import { cancelMyTask, listMyTasks } from "../alter/skills/taskActions.js";
import { logger } from "../log/logger.js";

const sendError = (res, err) => {
  const pub = toPublicAlterError(err);
  if (pub.status >= 500) logger.error(`alter task: ${err?.message}`);
  return res.status(pub.status).send({ code: pub.code, message: pub.message });
};

/** @route GET /ai/alter/tasks?season= */
export const list = async (req, res) => {
  try {
    const tasks = await listMyTasks({
      academyId: req.user.academyId,
      userId: req.user._id,
      seasonId: String(req.query?.season || ""),
    });
    return res.status(200).send({ tasks });
  } catch (err) {
    return sendError(res, err);
  }
};

/** @route POST /ai/alter/tasks/:id/cancel */
export const cancel = async (req, res) => {
  try {
    const plan = await cancelMyTask({ academyId: req.user.academyId, userId: req.user._id, taskId: req.params.id });
    return res.status(200).send({ plan });
  } catch (err) {
    return sendError(res, err);
  }
};
