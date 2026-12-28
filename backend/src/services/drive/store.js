/**
 * 파일 내용을 넣는 한 길: 자리를 잡고(pending 버전) → 용량을 보고 → S3에 쓰고 → 항목을 만든다.
 * 업로드·새 버전·편집·복원·사본·「내 자료에 저장」이 모두 이 길을 지난다. 실패하면 쓴 것을 되돌리고,
 * 서버가 죽어 되돌리지 못한 것은 하루 정리(cleanup.js)가 pending 기록을 보고 치운다.
 */
import mongoose from "mongoose";
import { deleteDriveFiles, newDriveKey } from "../../_s3/driveFiles.js";
import { logger } from "../../log/logger.js";
import { DriveVersion } from "../../models/index.js";
import { assertAndIncrementStorage, incrementStorageUsage } from "../academyStorage.js";
import { spaceQuery } from "./place.js";
import { assertWithinLimit } from "./quota.js";
import { queueText } from "./text.js";

/** 버전들의 파일과 기록을 지운다. 기록을 지운 쪽만 용량을 줄여, 두 곳에서 함께 불러도 한 번만 준다. */
export const dropVersions = async (academyId, versions) => {
  await deleteDriveFiles(versions.map(({ key }) => key));
  for (const { _id, size, counted } of versions) {
    const { deletedCount } = await DriveVersion(academyId).deleteOne({ _id });
    if (deletedCount && counted) await incrementStorageUsage(academyId, -size);
  }
};

export const dropVersion = (academyId, version) => dropVersions(academyId, [version]);

/** 위와 같되 던지지 않는다. 남은 것은 하루 정리가 치운다. 여기서 던지면 처음 실패한 까닭이 가려진다. */
export const tryDropVersion = (academyId, version) =>
  dropVersion(academyId, version).catch((err) => logger.error(`drive discard failed: ${err.message}`));

/**
 * @param {{ academyId: string, space: Object, user: Object, itemId?: ObjectId, number?: number, ext: string, size: number, record?: Object }} target
 *   itemId·number는 이미 있는 파일의 새 버전일 때만. record는 버전 기록에 함께 적을 값(how·since·lost…)
 * @param {(key: string) => Promise<void>} put 이 키에 내용을 쓴다
 * @param {(version: Object) => Promise<Object>} commit 이 버전을 지금 버전으로 하는 항목을 만들거나 고친다
 * @returns {Promise<Object>} commit의 결과
 */
export const storeFile = async ({ academyId, space, user, itemId, number = 1, ext, size, record = {} }, put, commit) => {
  const version = await DriveVersion(academyId).create({
    ...record,
    itemId: itemId ?? new mongoose.Types.ObjectId(),
    number,
    ...spaceQuery(space),
    key: newDriveKey(academyId, ext),
    size,
    by: user._id,
    byName: user.userName,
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
    await tryDropVersion(academyId, { _id: version._id, key: version.key, size, counted });
    throw err;
  }
  await DriveVersion(academyId).updateOne({ _id: version._id }, { $set: { pending: false } });
  queueText(academyId, result);
  return result;
};
