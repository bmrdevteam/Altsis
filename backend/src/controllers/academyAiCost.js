/**
 * 소유자용 AI 원가 보고서 HTTP. 계산은 services/aiCostReport.js에 있다.
 */
import { logger } from "../log/logger.js";
import { FIELD_INVALID, __NOT_FOUND } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { Academy } from "../models/index.js";
import { costMonthWindow, getAiCostReport } from "../services/aiCostReport.js";

/**
 * @memberof APIs.AcademyAPI
 * @function RAcademyAiCost API
 * @route GET /academies/:academyId/ai/cost?month=YYYY-MM (한국 시간, 비면 이번 달)
 * @auth owner
 */
export const getAiCost = async (req, res) => {
  try {
    const window = costMonthWindow(req.query.month);
    if (!window) return res.status(400).send({ message: FIELD_INVALID("month") });
    const { academyId } = req.params;
    if (!(await Academy.exists({ academyId }))) return res.status(404).send({ message: __NOT_FOUND("academy") });
    return res.status(200).send({ report: await getAiCostReport(academyId, window) });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
