/**
 * 하루 한 번: 기한이 지난 휴지통과 만들다 만 사본을 지우고, 끝나지 않은 업로드의 파일을 치우고, 찾기용 글을 못 뽑은 파일을 마저 읽는다.
 * 서버가 여러 대여도 한 곳만 돈다(Redis). 다시 돌려도 결과가 같다.
 */
import cron from "node-cron";
import { conn } from "../../_database/mongodb/index.js";
import { client } from "../../_database/redis/index.js";
import { logger } from "../../log/logger.js";
import { DriveItem, DriveVersion } from "../../models/index.js";
import { DRIVE_LIMITS } from "./limits.js";
import { dropVersion } from "./store.js";
import { TEXT_EXTENSIONS, indexText } from "./text.js";
import { purgeItem } from "./trash.js";

const LOCK_SECONDS = 6 * 60 * 60;
/** 하루에 마저 읽는 파일 수 */
const TEXTS_A_DAY = 300;

/** 끝나지 않은 버전 하나. 항목까지 만든 뒤에 끊긴 것이면 살리고, 아니면 파일과 기록을 지운다. */
const settle = async (academyId, version) => {
  const used = await DriveItem(academyId).exists({ _id: version.itemId, versionId: version._id });
  if (used) {
    await DriveVersion(academyId).updateOne({ _id: version._id }, { $set: { pending: false } });
    return;
  }
  await dropVersion(academyId, version);
};

export const cleanAcademy = async (academyId, now = new Date()) => {
  const expired = await DriveItem(academyId).find({ live: false, purgeAt: { $lte: now } }).select("_id").lean();
  const unfinished = await DriveVersion(academyId)
    .find({ pending: true, createdAt: { $lte: new Date(now.getTime() - DRIVE_LIMITS.pendingMs) } })
    .select("itemId key size counted")
    .lean();
  const unread = await DriveItem(academyId)
    .find({ kind: "file", live: true, indexed: { $ne: true }, ext: { $in: TEXT_EXTENSIONS }, size: { $lte: DRIVE_LIMITS.editBytes } })
    .select("key versionId ext")
    .limit(TEXTS_A_DAY)
    .lean();
  const jobs = [
    ...expired.map((item) => () => purgeItem(academyId, item)),
    ...unfinished.map((version) => () => settle(academyId, version)),
    ...unread.map((item) => () => indexText(academyId, item)),
  ];
  for (const job of jobs) {
    try {
      await job();
    } catch (err) {
      // 하나가 실패해도 나머지는 한다. 남은 것은 다음 날 다시 잡힌다.
      logger.error(`drive cleanup failed (${academyId}): ${err.message}`);
    }
  }
};

export const runDriveCleanup = async (now = new Date()) => {
  try {
    if (!(await client.v4.set("drive-cleanup", "1", { NX: true, EX: LOCK_SECONDS }))) return;
    for (const academyId of Object.keys(conn).filter((id) => id !== "root")) await cleanAcademy(academyId, now);
  } catch (err) {
    logger.error(`drive cleanup failed: ${err.message}`);
  }
};

export const startDriveCleanup = () => cron.schedule("40 3 * * *", () => runDriveCleanup());
