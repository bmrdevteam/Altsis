/**
 * SchoolAPI — 학교 전체 알림 설정
 */
import { logger } from "../log/logger.js";
import { FIELD_INVALID, FIELD_REQUIRED, __NOT_FOUND } from "../messages/index.js";
import { School } from "../models/index.js";
import { parseSchoolNotificationPatch } from "../services/schoolNotifications.js";
import { fail } from "../messages/sentences.js";

/**
 * @memberof APIs.SchoolAPI
 * @function USchoolNotificationEvents API
 * @description 학교 전체 알림 설정 수정 API. 보낸 칸만 바꾼다.
 *
 * @param {Object} req
 * @param {"PUT"} req.method
 * @param {"/schools/:_id/notificationEvents"} req.url - 옛 화면은 /schools/:_id/boardNotificationEvents
 * @param {Object} req.user - "admin"|"manager"
 * @param {Object} req.body
 * @param {Object?} req.body.notificationEvents
 * @param {Object?} req.body.boardNotificationEvents
 *
 * @param {Object} res
 * @param {Object} res.notificationEvents
 * @param {Object} res.boardNotificationEvents
 */
export const updateNotificationEvents = async (req, res) => {
  try {
    const { set, invalid } = parseSchoolNotificationPatch(req.body);
    if (invalid) {
      return res.status(400).send({ message: FIELD_INVALID(invalid) });
    }
    if (Object.keys(set).length === 0) {
      return res.status(400).send({
        message: FIELD_REQUIRED("notificationEvents|boardNotificationEvents"),
      });
    }

    const school = await School(req.user.academyId).findByIdAndUpdate(
      req.params._id,
      { $set: set },
      { new: true }
    );
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    return res.status(200).send({
      notificationEvents: school.notificationEvents,
      boardNotificationEvents: school.boardNotificationEvents,
    });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
