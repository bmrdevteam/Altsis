import { Academy } from "../models/index.js";
import { logger } from "../log/logger.js";
import { fail } from "../messages/sentences.js";
import { driveFeaturesOf } from "../services/drive/usable.js";
import { assertShiftEnabled, sendPlanError } from "../services/entitlement.js";

/**
 * 자료 드라이브를 켠 학원만 지난다. isLoggedIn 뒤에 쓴다.
 * 꺼져 있으면 없는 주소와 같게 404로 답한다. 자료는 지우지 않으므로 다시 켜면 그대로 보인다.
 */
export const requireDrive = async (req, res, next) => {
  try {
    const academy = await Academy.findOne({ academyId: req.user.academyId });
    if (!academy?.driveEnabled) return res.status(404).send({ message: "DRIVE_NOT_FOUND" });
    try {
      assertShiftEnabled(academy);
    } catch (err) {
      if (sendPlanError(res, err)) return undefined;
      throw err;
    }
    req.driveFeatures = driveFeaturesOf(academy);
    return next();
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
