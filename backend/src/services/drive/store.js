/**
 * 파일 내용을 넣는 한 길: 자리를 잡고(pending 버전) → 용량을 보고 → S3에 쓰고 → 항목을 만든다.
 * 업로드·새 버전·사본·「내 자료에 저장」이 모두 이 길을 지난다. 실패하면 쓴 것을 되돌리고,
 * 서버가 죽어 되돌리지 못한 것은 하루 정리(cleanup.js)가 pending 기록을 보고 치운다.
 */
import mongoose from "mongoose";
import { deleteDriveFiles, newDriveKey } from "../../_s3/driveFiles.js";
import { logger } from "../../log/logger.js";
import { DriveVersion } from "../../models/index.js";
import { assertAndIncrementStorage, incrementStorageUsage } from "../academyStorage.js";
import { spaceQuery } from "./place.js";
import { assertWithinLimit } from "./quota.js";

const discard = async (academyId, version, counted) => {
  try {
    await deleteDriveFiles([version.key]);
    await DriveVersion(academyId).deleteOne({ _id: version._id });
    if (counted) await incrementStorageUsage(academyId, -version.size);
  } catch (err) {
    // 남은 것은 하루 정리가 치운다. 여기서 던지면 처음 실패한 까닭이 가려진다.
    logger.error(`drive discard failed: ${err.message}`);
  }
};

/**
 * @param {{ academyId: string, space: Object, user: Object, itemId?: ObjectId, number?: number, ext: string, size: number }} target
 *   itemId·number는 이미 있는 파일의 새 버전일 때만
 * @param {(key: string) => Promise<void>} put 이 키에 내용을 쓴다
 * @param {(version: Object) => Promise<Object>} commit 이 버전을 지금 버전으로 하는 항목을 만들거나 고친다
 * @returns {Promise<Object>} commit의 결과
 */
export const storeFile = async ({ academyId, space, user, itemId, number = 1, ext, size }, put, commit) => {
  const version = await DriveVersion(academyId).create({
    itemId: itemId ?? new mongoose.Types.ObjectId(),
    number,
    ...spaceQuery(space),
    key: newDriveKey(academyId, ext),
    size,
    by: user._id,
    original: number === 1,
  });
  let counted = false;
  let result;
  try {
    await assertWithinLimit(academyId, space, user);
    await assertAndIncrementStorage(academyId, size);
    counted = true;
    await DriveVersion(academyId).updateOne({ _id: version._id }, { $set: { counted } });
    await put(version.key);
    result = await commit(version);
  } catch (err) {
    await discard(academyId, version, counted);
    throw err;
  }
  await DriveVersion(academyId).updateOne({ _id: version._id }, { $set: { pending: false } });
  return result;
};
