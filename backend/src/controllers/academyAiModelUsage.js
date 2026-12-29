/** 모델별 사용량 HTTP. 계산은 services/aiModelUsage.js에 있다. */
import { logger } from "../log/logger.js";
import { FIELD_INVALID, PERMISSION_DENIED } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { costMonthWindow } from "../services/aiCostReport.js";
import { getAiModelUsage as readModelUsage } from "../services/aiModelUsage.js";
import { canManageAcademy } from "../utils/academyScope.js";

/**
 * @memberof APIs.AcademyAPI
 * @function RAcademyAiModelUsage API
 * @route GET /academies/:academyId/ai/model-usage?month=YYYY-MM (한국 시간, 비면 이번 달)
 * @auth owner | admin (admin은 본인 아카데미만)
 */
export const getAiModelUsage = async (req, res) => {
  try {
    const { academyId } = req.params;
    if (!canManageAcademy(req.user, academyId)) return res.status(403).send({ message: PERMISSION_DENIED });
    const window = costMonthWindow(req.query.month);
    if (!window) return res.status(400).send({ message: FIELD_INVALID("month") });
    return res.status(200).send({ report: await readModelUsage(academyId, window) });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
