/**
 * 아카데미의 이번 달 Alt가 한도의 80%를 넘는 순간 관리자에게 한 번 알린다.
 * 사용량을 더한 바로 그 요청의 전후 값으로 판단하므로 같은 달에 두 번 보내지 않는다(한도를 올린 뒤 다시 넘으면 다시 보낸다).
 */
import { logger } from "../log/logger.js";
import { notices } from "../notices/catalog.js";
import { TOKENS_PER_ALT } from "../constants/aiAltRates.js";
import { normalizePlans } from "./entitlement.js";
import { hasAnySchoolManagerRole } from "../utils/schoolManager.js";

export const CTRL_WARN_RATIO = 0.8;

/** 이번에 더한 만큼으로 80% 선을 넘었는가 */
export const crossedCtrlWarning = ({ tokenLimit, usedTokens, delta }) => {
  if (!(tokenLimit > 0)) return false;
  const line = tokenLimit * CTRL_WARN_RATIO;
  return usedTokens >= line && usedTokens - delta < line;
};

/** @param {object} academy 더한 뒤의 아카데미 @param {number} delta 이번에 더한 양 */
export const notifyCtrlUsage = async (academy, delta) => {
  const { ctrl } = normalizePlans(academy);
  if (!ctrl.enabled || !crossedCtrlWarning({ tokenLimit: ctrl.tokenLimit, usedTokens: ctrl.usedTokens, delta })) return;
  try {
    const { User } = await import("../models/index.js");
    const candidates = await User(academy.academyId)
      .find({ $or: [{ auth: { $in: ["admin", "manager"] } }, { "schools.schoolAuth": "manager" }], isActive: { $ne: false } })
      .select("userId userName auth schools")
      .lean();
    const managers = candidates.filter(hasAnySchoolManagerRole);
    const { sendAutoNotification } = await import("./notifications.js");
    await sendAutoNotification({
      academyId: academy.academyId,
      toUserList: managers.map((row) => ({ user: row._id, userId: row.userId, userName: row.userName })),
      notificationType: "direct",
      ...notices.altUsageWarning({
        used: Math.floor(ctrl.usedTokens / TOKENS_PER_ALT).toLocaleString("en-US"),
        limit: Math.floor(ctrl.tokenLimit / TOKENS_PER_ALT).toLocaleString("en-US"),
      }),
    });
  } catch (err) {
    logger.warn(`ctrl usage notice failed (${academy.academyId}): ${err.message}`);
  }
};
