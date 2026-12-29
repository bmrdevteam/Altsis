import { Academy } from "../models/index.js";
import { assertShiftEnabled, sendPlanError } from "../services/entitlement.js";
import { fail } from "../messages/sentences.js";

/**
 * 자료 모아보기(#2386)가 읽을 수 있는 기능을 정한다. isLoggedIn 뒤에 쓴다.
 * 보드·채팅 화면과 같은 조건(학원의 보드·채팅 켜짐, Shift 요금제)을 보고, 결과를 req.materialFeatures에 둔다.
 * 둘 다 꺼져 있으면 읽을 자료가 없으므로 막는다.
 */
export const resolveMaterialFeatures = async (req, res, next) => {
  try {
    if (!req.user?.academyId) return res.status(403).send({ message: "PERMISSION_DENIED" });
    const academy = await Academy.findOne({ academyId: req.user.academyId });
    if (!academy) return res.status(404).send({ message: "ACADEMY_NOT_FOUND" });
    try {
      assertShiftEnabled(academy);
    } catch (err) {
      if (sendPlanError(res, err)) return undefined;
      throw err;
    }
    const features = { board: Boolean(academy.boardEnabled), chat: Boolean(academy.chatEnabled) };
    if (!features.board && !features.chat) return res.status(403).send({ message: "BOARD_NOT_ENABLED" });
    req.materialFeatures = features;
    return next();
  } catch (err) {
    return fail(res, 500, "serverError");
  }
};
