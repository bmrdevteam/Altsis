/** 하루 한 번: 보관 기간이 끝난, 계정 없이 받은 응답을 지운다. 서버가 여러 대여도 한 곳만 돈다(Redis). */
import cron from "node-cron";
import { conn } from "../../_database/mongodb/index.js";
import { client } from "../../_database/redis/index.js";
import { logger } from "../../log/logger.js";
import { AltForm, AltSheetRow } from "../../models/index.js";
import { eraseGuestRow } from "./submit.js";

const LOCK_SECONDS = 6 * 60 * 60;

export const eraseExpired = async (academyId, now = new Date()) => {
  const rows = await AltSheetRow(academyId).find({ "_guest.eraseAt": { $lte: now } });
  const forms = new Map((await AltForm(academyId).find({ _id: { $in: rows.map((row) => row.form) } })).map((form) => [String(form._id), form]));
  for (const row of rows) {
    try {
      await eraseGuestRow(academyId, row, forms.get(String(row.form)));
    } catch (err) {
      // 하나가 실패해도 나머지는 지운다. 남은 것은 다음 날 다시 잡힌다.
      logger.error(`guest erase failed (${academyId}): ${err.message}`);
    }
  }
  return rows.length;
};

export const runGuestErase = async (now = new Date()) => {
  try {
    if (!(await client.v4.set("guest-erase", "1", { NX: true, EX: LOCK_SECONDS }))) return;
    for (const academyId of Object.keys(conn).filter((id) => id !== "root")) await eraseExpired(academyId, now);
  } catch (err) {
    logger.error(`guest erase failed: ${err.message}`);
  }
};

export const startGuestErase = () => cron.schedule("20 4 * * *", () => runGuestErase());
