import { logger } from "../log/logger.js";
import { Academy } from "../models/Academy.js";
import { __NOT_FOUND } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { upperChoice } from "../services/aiQuality.js";
import { getMyAiUsage as getMyAiUsageSvc } from "../services/aiUsageQuota.js";

/**
 * @memberof APIs.AIAPI
 * @function RMyAiUsage API
 * @route GET /ai/usage/me
 * @description 로그인 사용자의 오늘 AI Alt 사용량·한도 (1 Alt = 10,000 토큰)
 */
export const getMyAiUsage = async (req, res) => {
  try {
    const academy = await Academy.findOne({ academyId: req.user.academyId });
    if (!academy) {
      return res.status(404).send({ message: __NOT_FOUND("academy") });
    }
    const usage = await getMyAiUsageSvc(
      req.user.academyId,
      req.user,
      academy
    );
    // 입력칸에서 고를 수 있는 고성능 모델. 학생에게는 보이지 않는다(services/aiQuality.js).
    const upper = await upperChoice({ academyId: req.user.academyId, user: req.user }).catch(() => null);
    return res.status(200).send({ ...usage, upper });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
