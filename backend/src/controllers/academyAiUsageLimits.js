/** 사용자별 하루 Alt 한도의 조회와 저장(학교 관리 > AI). 규칙은 services/aiUsageLimits.js에 있다. */
import { logger } from "../log/logger.js";
import { FIELD_REQUIRED, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { Academy } from "../models/index.js";
import { getAiUsageLimitSummary } from "../services/aiUsageLimitSummary.js";
import { canManageAiUsageLimits, normalizeAiUsageLimits } from "../services/aiUsageLimits.js";

/**
 * @memberof APIs.AcademyAPI
 * @function RAcademyAiUsageLimits API
 * @description 역할별 하루 Alt, 역할별 인원, 학원의 월 한도
 * @auth owner | admin | manager (admin/manager는 본인 아카데미만)
 */
export const getAiUsageLimits = async (req, res) => {
  try {
    if (!canManageAiUsageLimits(req.user, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }
    const summary = await getAiUsageLimitSummary(req.params.academyId);
    if (!summary) return res.status(404).send({ message: __NOT_FOUND("academy") });
    return res.status(200).send(summary);
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.AcademyAPI
 * @function UAcademyAiUsageLimits API
 * @description 아카데미 사용자별 일일 Alt 한도 설정(역할별, 필요한 사람은 따로)
 * @version 1.0.0
 * @auth owner | admin | manager (admin/manager는 본인 아카데미만)
 *
 * @param {Object} req.body
 * @param {boolean} req.body.enabled
 * @param {{ manager: number, teacher: number, student: number }} [req.body.roles] - 역할별 1인당 하루 Alt
 * @param {Array<{ user: string, userId: string, userName: string, dailyAlts: number }>} [req.body.users] - 따로 정한 사람
 * @param {number} [req.body.dailyUserAlts] - roles 없이 보내면 모든 역할을 이 값으로 바꾼다
 */
export const updateAiUsageLimits = async (req, res) => {
  try {
    if (!canManageAiUsageLimits(req.user, req.params.academyId)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const academy = await Academy.findOne({
      academyId: req.params.academyId,
    });
    if (!academy)
      return res.status(404).send({ message: __NOT_FOUND("academy") });

    const limits = normalizeAiUsageLimits(req.body, academy);
    if (limits.error) {
      return res.status(400).send({
        message: FIELD_REQUIRED(limits.error),
      });
    }

    academy.aiUsageLimits = limits.value;
    await academy.save();

    return res.status(200).send({
      academy: {
        ...academy.toObject(),
        aiUsageLimits: academy.aiUsageLimits,
      },
    });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
