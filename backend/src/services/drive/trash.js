/**
 * 휴지통. 폴더를 버리면 그 폴더 하나만 live=false가 되고, 안에 든 것은 위 폴더를 따라 함께 사라지고 함께 돌아온다.
 */
import { deleteDriveFiles } from "../../_s3/driveFiles.js";
import { DriveItem, DriveVersion } from "../../models/index.js";
import { incrementStorageUsage } from "../academyStorage.js";
import { openFolder, openItem, openTrashed, rightsOn } from "./access.js";
import { DRIVE_LIMITS, DriveError, denied, notFound } from "./limits.js";
import { withSpaceLock } from "./lock.js";
import { placeNamed, spaceQuery } from "./place.js";
import { fitsDepth, levelsBelow } from "./tree.js";

export const trashItem = async (ctx, id) => {
  const { item, space, rights } = await openItem(ctx, id);
  if (!rights.change) throw denied();
  const inside = (await levelsBelow(ctx.academyId, item, { max: DRIVE_LIMITS.moveItems })).flat();
  if (inside.some((row) => !rightsOn(space, row, ctx.user).change)) throw new DriveError(403, "DRIVE_OTHERS_INSIDE");
  const now = Date.now();
  const next = await DriveItem(ctx.academyId).findOneAndUpdate(
    { _id: item._id, live: true },
    { $set: { live: false, trashedAt: new Date(now), trashedBy: ctx.user._id, purgeAt: new Date(now + DRIVE_LIMITS.trashMs) } },
    { new: true }
  );
  if (!next) throw notFound();
  return { item: next, space };
};

/** 있던 폴더로 되돌린다. 그 폴더가 없거나 그사이 깊은 곳으로 옮겨져 깊이 한도를 넘으면 맨 위로, 이름이 겹치면 「(2)」를 붙인다. */
export const restoreItem = async (ctx, id) => {
  const { space } = await openTrashed(ctx, id);
  return withSpaceLock(ctx.academyId, space, async () => {
    const { item } = await openTrashed(ctx, id);
    const top = { id: null, path: [] };
    const home = await openFolder(ctx, space, item.parentId && String(item.parentId)).catch((err) => {
      if (err instanceof DriveError && err.status === 404) return top;
      throw err;
    });
    const folder = fitsDepth(home, item, await levelsBelow(ctx.academyId, item)) ? home : top;
    const next = await placeNamed(
      { academyId: ctx.academyId, space, parentId: folder.id, name: item.name, isFolder: item.kind === "folder", keepBoth: true },
      (named) =>
        DriveItem(ctx.academyId).findOneAndUpdate(
          { _id: item._id, live: false, purging: { $ne: true } },
          { $set: { ...named, parentId: folder.id, live: true, trashedAt: null, trashedBy: null, purgeAt: null } },
          { new: true }
        )
    );
    if (!next) throw notFound();
    return { item: next, space, toTop: Boolean(item.parentId) && !folder.id };
  });
};

/**
 * 영구 삭제. 아래층부터 파일 → 버전 → 항목 순서로 지운다. 끊기면 purgeAt이 남아 하루 정리가 이어서 하고,
 * 용량은 버전 기록을 지운 만큼만 줄이므로 두 번 돌려도 같다.
 * @param {string} academyId
 * @param {Object} root live=false인 항목
 */
export const purgeItem = async (academyId, root) => {
  const claimed = await DriveItem(academyId).findOneAndUpdate(
    { _id: root._id, live: false },
    { $set: { purging: true, purgeAt: new Date() } },
    { new: true }
  );
  if (!claimed) return;
  for (const level of [[claimed], ...(await levelsBelow(academyId, claimed))].reverse()) {
    const ids = level.map((item) => item._id);
    const versions = await DriveVersion(academyId).find({ itemId: { $in: ids } }).select("key size").lean();
    await deleteDriveFiles(versions.map((version) => version.key));
    await DriveVersion(academyId).deleteMany({ _id: { $in: versions.map((version) => version._id) } });
    await incrementStorageUsage(academyId, -versions.reduce((sum, version) => sum + version.size, 0));
    await DriveItem(academyId).deleteMany({ _id: { $in: ids } });
  }
};

export const purgeTrashed = async (ctx, id) => {
  const { item, rights } = await openTrashed(ctx, id);
  if (!rights.purge) throw denied();
  await purgeItem(ctx.academyId, item);
};

/**
 * 자리의 주인(계정·보드)이 지워질 때: 든 것을 모두 휴지통에 넣어 30일 뒤 지워지게 한다.
 * @param {string} academyId
 * @param {{ type: "user"|"board", id: unknown }} space
 */
export const trashSpace = async (academyId, space) => {
  const now = Date.now();
  await DriveItem(academyId).updateMany(
    { ...spaceQuery(space), parentId: null, live: true },
    { $set: { live: false, trashedAt: new Date(now), purgeAt: new Date(now + DRIVE_LIMITS.trashMs) } }
  );
};
