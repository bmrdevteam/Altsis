/** 소유자 「사용량」 HTTP. 계산은 services/usage/report.js에 있다. */
import { logger } from "../log/logger.js";
import { FIELD_INVALID } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { Academy } from "../models/index.js";
import { getUsageReport, usageMonth } from "../services/usage/report.js";

/**
 * @memberof APIs.PlatformAPI
 * @function RPlatformUsage API
 * @route GET /platform/usage?month=YYYY-MM (한국 시간, 비면 이번 달)
 * @auth owner
 */
export const getUsage = async (req, res) => {
  try {
    const window = usageMonth(req.query.month);
    if (!window) return res.status(400).send({ message: FIELD_INVALID("month") });
    const academies = await Academy.find({ academyId: { $ne: "root" } })
      .select("academyId academyName plans aiEnabled boardEnabled chatEnabled sitePublishEnabled")
      .lean();
    return res.status(200).send({ report: await getUsageReport(academies, window) });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
