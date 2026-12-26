/**
 * 옮기기와 사본.
 *  - 같은 자리 안의 이동: parentId 하나만 바꾼다. 자리마다 하나씩만 한다(lock.js).
 *  - 다른 자리로의 이동: 사본을 다 만든 뒤 원본을 휴지통에 넣는다. 지난 버전은 따라가지 않는다.
 *  - 사본: 맨 위 항목을 숨긴 채(live=false) 안을 채우고, 다 되면 한 번에 드러낸다. 끊기면 purgeAt을 보고 하루 정리가 치운다.
 */
import mongoose from "mongoose";
import { copyToDrive, driveFileStream, storedSize } from "../../_s3/driveFiles.js";
import { logger } from "../../log/logger.js";
import { DriveItem } from "../../models/index.js";
import { resolveMaterialFile } from "../materials.js";
import { MY_SPACE, idText, openFolder, openItem, rightsOn } from "./access.js";
import { DRIVE_LIMITS, DriveError, denied, notFound } from "./limits.js";
import { withSpaceLock } from "./lock.js";
import { cleanName, extensionOf, nameKeyOf } from "./names.js";
import { placeNamed } from "./place.js";
import { storeFile } from "./store.js";
import { purgeItem, trashItem } from "./trash.js";
import { fitsDepth, levelsBelow } from "./tree.js";
import { assertAcceptable, newItem, openTarget } from "./write.js";

/** 이 폴더 안에 넣어도 되는지: 자기나 자기 아래가 아니고, 깊이 한도를 넘지 않는다. */
const assertFits = (item, levels, folder) => {
  if (folder.path.some((step) => step.id === idText(item))) throw new DriveError(409, "DRIVE_INTO_ITSELF");
  if (!fitsDepth(folder, item, levels)) throw new DriveError(409, "DRIVE_TOO_DEEP");
};

const moveWithin = (ctx, id, space, parent) =>
  withSpaceLock(ctx.academyId, space, async () => {
    const { item, rights } = await openItem(ctx, id);
    const folder = await openFolder(ctx, space, parent);
    if (!rights.change) throw denied();
    if (idText(item.parentId) === idText(folder.id)) return { item, space };
    const levels = await levelsBelow(ctx.academyId, item, { max: DRIVE_LIMITS.moveItems });
    if (levels.flat().some((row) => !rightsOn(space, row, ctx.user).change)) throw new DriveError(403, "DRIVE_OTHERS_INSIDE");
    assertFits(item, levels, folder);
    const next = await placeNamed(
      { academyId: ctx.academyId, space, parentId: folder.id, name: item.name, isFolder: item.kind === "folder", keepBoth: true },
      (named) =>
        DriveItem(ctx.academyId).findOneAndUpdate({ _id: item._id, live: true }, { $set: { ...named, parentId: folder.id } }, { new: true })
    );
    if (!next) throw notFound();
    return { item: next, space };
  });

/** 내용이 같으니 뽑아 둔 글과 작은 그림도 그대로 쓴다. 받은 파일에는 없다. */
const carried = async (academyId, source) => {
  if (!source._id) return {};
  const row = await DriveItem(academyId).findById(source._id).select("versionId indexed thumbOf text thumb").lean();
  if (!row || idText(row.versionId) !== idText(source.versionId)) return {};
  const thumb = row.thumb && idText(row.thumbOf) === idText(row.versionId) ? row.thumb : null;
  return { ...(row.indexed ? { indexed: true, text: row.text } : {}), ...(thumb ? { thumb } : {}) };
};

/** 파일 하나를 새 키로 복사해 항목을 만든다. 「함께 편집」은 따라가지 않는다. */
const copyFile = async (ctx, { source, space, parentId, live }) => {
  const kept = await carried(ctx.academyId, source);
  return storeFile(
    { academyId: ctx.academyId, space, user: ctx.user, ext: source.ext, size: source.size },
    (key) => copyToDrive({ from: source.key, key, ext: source.ext }),
    (version) =>
      DriveItem(ctx.academyId).create({
        ...newItem({ space, parentId, kind: "file", user: ctx.user }),
        name: source.name,
        nameKey: source.nameKey,
        ext: source.ext,
        size: source.size,
        key: version.key,
        versionId: version._id,
        ...kept,
        ...(kept.thumb ? { thumbOf: version._id } : {}),
        _id: version.itemId,
        ...live,
      })
  );
};

const copyFolder = (ctx, { source, space, parentId, live }) =>
  DriveItem(ctx.academyId).create({
    ...newItem({ space, parentId, kind: "folder", user: ctx.user }),
    name: source.name,
    nameKey: source.nameKey,
    _id: new mongoose.Types.ObjectId(),
    ...live,
  });

const copyOne = (ctx, args) => (args.source.kind === "folder" ? copyFolder(ctx, args) : copyFile(ctx, args));

/** 숨겨 둔 사본을 고른 폴더에 드러낸다. 만드는 사이 폴더가 옮겨지거나 버려졌을 수 있어 다시 본다. */
const reveal = (ctx, { root, levels, space, parent }) =>
  withSpaceLock(ctx.academyId, space, async () => {
    const folder = await openFolder(ctx, space, parent);
    assertFits(root, levels, folder);
    return placeNamed(
      { academyId: ctx.academyId, space, parentId: folder.id, name: root.name, isFolder: root.kind === "folder", keepBoth: true },
      (named) =>
        DriveItem(ctx.academyId).findOneAndUpdate(
          { _id: root._id },
          { $set: { ...named, parentId: folder.id, live: true, purgeAt: null } },
          { new: true }
        )
    );
  });

/** 만들다 만 사본을 치운다. 실패하면 purgeAt을 보고 하루 정리가 치운다. */
const dropHidden = (ctx, root) =>
  purgeItem(ctx.academyId, root).catch((err) => logger.error(`drive copy cleanup failed: ${err.message}`));

/** 볼 수 있는 항목의 사본을 만든다. */
export const copyItem = async (ctx, id, { space: ref, parent }) => {
  const { item } = await openItem(ctx, id);
  const { space, folder } = await openTarget(ctx, { space: ref, parent });
  const levels = await levelsBelow(ctx.academyId, item, { max: DRIVE_LIMITS.copyItems });
  if (!fitsDepth(folder, item, levels)) throw new DriveError(409, "DRIVE_TOO_DEEP");

  const hidden = { live: false, purgeAt: new Date(Date.now() + DRIVE_LIMITS.pendingMs) };
  const root = await copyOne(ctx, { source: item, space, parentId: folder.id, live: hidden });
  try {
    const copies = new Map([[idText(item), root._id]]);
    for (const level of levels) {
      for (const source of level) {
        const made = await copyOne(ctx, { source, space, parentId: copies.get(idText(source.parentId)), live: {} });
        copies.set(idText(source), made._id);
      }
    }
    return { item: await reveal(ctx, { root, levels, space, parent }), space };
  } catch (err) {
    await dropHidden(ctx, root);
    throw err;
  }
};

/** 옮긴다. 다른 자리면 사본을 만든 뒤 원본을 버린다. */
export const moveItem = async (ctx, id, { space: ref, parent }) => {
  const from = await openItem(ctx, id);
  if (!from.rights.change) throw denied();
  const { space } = await openTarget(ctx, { space: ref, parent });
  if (space.type === from.space.type && space.id === from.space.id) return moveWithin(ctx, id, space, parent);
  // 원본을 버릴 수 있는지 먼저 본다. 사본만 생기고 멈추지 않게 한다.
  const levels = await levelsBelow(ctx.academyId, from.item, { max: DRIVE_LIMITS.copyItems });
  if (levels.flat().some((row) => !rightsOn(from.space, row, ctx.user).change)) throw new DriveError(403, "DRIVE_OTHERS_INSIDE");
  const made = await copyItem(ctx, id, { space: ref, parent });
  await trashItem(ctx, id);
  return made;
};

/** 받은 파일(글 첨부·채팅 파일) 하나. 읽을 수 있는지는 받은 파일의 판정을 그대로 쓴다. */
const openReceived = async (ctx, id) => {
  const { key, fileName, error } = await resolveMaterialFile({ academyId: ctx.academyId, user: ctx.user, features: ctx.features, id });
  if (error) throw new DriveError(error.status, error.message);
  const size = await storedSize(key);
  if (size === null) throw notFound();
  return { key, fileName, size };
};

/** 받은 파일의 내용. 화면이 글·채팅·양식에 다시 붙일 때 읽는다. */
export const openReceivedContent = async (ctx, id) => {
  const { key, size } = await openReceived(ctx, id);
  return { size, stream: driveFileStream(key) };
};

/** 받은 파일의 사본을 내 자료에 둔다. */
export const importReceived = async (ctx, { id, parent }) => {
  const { space, folder } = await openTarget(ctx, { space: MY_SPACE, parent });
  const { key: from, fileName, size } = await openReceived(ctx, id);
  const name = cleanName(fileName);
  assertAcceptable(name, size);
  const source = { name, nameKey: nameKeyOf(name), ext: extensionOf(name), size, key: from, kind: "file" };
  const hidden = { live: false, purgeAt: new Date(Date.now() + DRIVE_LIMITS.pendingMs) };
  const root = await copyFile(ctx, { source, space, parentId: folder.id, live: hidden });
  try {
    return { item: await reveal(ctx, { root, levels: [], space, parent }), space };
  } catch (err) {
    await dropHidden(ctx, root);
    throw err;
  }
};
