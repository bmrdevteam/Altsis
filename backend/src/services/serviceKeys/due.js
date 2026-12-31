/** 키를 바꿀 날이 다가오면 소유자에게 한 달 전, 일주일 전, 그날 한 번씩 알린다. */
import cron from "node-cron";
import { logger } from "../../log/logger.js";
import { notices } from "../../notices/catalog.js";
import { ROOT_ACADEMY_ID } from "../../utils/ownerBootstrap.js";
import { addDays, dayKey } from "../../utils/schoolTime.js";
import { loadSchoolTimeZone } from "../academyTimeZone.js";
import { claimServiceKeyNotice, loadServiceKeys, serviceKeyDates } from "./store.js";

/** 며칠 전에 알리는가. 작은 것부터 */
const STAGES = [0, 7, 30];
export const SOON_DAYS = 30;

/** 소유자 화면과 알림에 쓰는 이름. 회사 이름이라 두 언어에서 같다 */
const NAMES = { google: "Google", pixabay: "Pixabay", ai: "AI" };

export const today = async (now = new Date()) => dayKey(now, await loadSchoolTimeZone(ROOT_ACADEMY_ID));

/** @returns {"due"|"soon"|null} */
export const dueOf = (changeOn, day) => {
  if (!changeOn) return null;
  if (changeOn <= day) return "due";
  return changeOn <= addDays(day, SOON_DAYS) ? "soon" : null;
};

/** 지금 알릴 단계(며칠 전). 아직이면 null */
export const stageOf = (changeOn, day) => STAGES.find((days) => changeOn <= addDays(day, days)) ?? null;

/** 키를 바꾸면 다가온 날은 한 해 뒤로 민다. 넉넉히 남은 날은 그대로 둔다. */
export const nextChangeOn = (changeOn, day) => (dueOf(changeOn, day) ? addDays(day, 365) : changeOn);

export const notifyDueKeys = async (now = new Date()) => {
  try {
    await loadServiceKeys();
    const day = await today(now);
    for (const [id, changeOn] of Object.entries(serviceKeyDates())) {
      const stage = stageOf(changeOn, day);
      if (stage === null || !(await claimServiceKeyNotice(id, `${changeOn}:${stage}`))) continue;
      const { User } = await import("../../models/index.js");
      const owners = await User(ROOT_ACADEMY_ID).find({ auth: "owner" }).select("userId userName").lean();
      const { sendAutoNotification } = await import("../notifications.js");
      await sendAutoNotification({
        academyId: ROOT_ACADEMY_ID,
        toUserList: owners.map((row) => ({ user: row._id, userId: row.userId, userName: row.userName })),
        notificationType: "direct",
        ...notices.serviceKeyDue({ name: NAMES[id], changeOn }),
      });
    }
  } catch (err) {
    logger.error(`service key notice failed: ${err.message}`);
  }
};

/** 매일 09:10(서버 시각) */
export const startServiceKeyNotices = () => cron.schedule("10 9 * * *", () => notifyDueKeys());
