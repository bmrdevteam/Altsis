/** 자료를 만들고 고치는 일: 폴더, 업로드, 새 버전, 이름. 지우기는 trash.js, 옮기기와 사본은 transfer.js. */
import { putDriveFile } from "../../_s3/driveFiles.js";
import { DriveItem, DriveVersion } from "../../models/index.js";
import { openFolder, openItem, openSpace, rightsOn } from "./access.js";
import { DRIVE_LIMITS, DriveError, denied, invalid } from "./limits.js";
import { withSpaceLock } from "./lock.js";
import { cleanName, extensionOf, isExecutable, nameKeyOf, renamed } from "./names.js";
import { placeNamed, spaceQuery } from "./place.js";
import { storeFile } from "./store.js";

/** 새 항목에 늘 들어가는 값. */
export const newItem = ({ space, parentId, kind, user }) => ({
  ...spaceQuery(space),
  parentId,
  kind,
  rank: kind === "folder" ? 0 : 1,
  createdBy: user._id,
  createdByName: user.userName,
  modifiedByName: user.userName,
  modifiedAt: new Date(),
});

/** 쓸 수 있는 자리와 그 안의 폴더. */
export const openTarget = async (ctx, { space: ref, parent }) => {
  const space = await openSpace(ctx, ref);
  if (!space.canWrite) throw denied();
  return { space, folder: await openFolder(ctx, space, parent) };
};

export const createFolder = async (ctx, { space: ref, parent, name }) => {
  const { space } = await openTarget(ctx, { space: ref, parent });
  const text = cleanName(name, { isFolder: true });
  // 잠근 뒤에 깊이를 다시 본다: 그사이 위 폴더가 더 깊은 곳으로 옮겨질 수 있다.
  return withSpaceLock(ctx.academyId, space, async () => {
    const folder = await openFolder(ctx, space, parent);
    if (folder.path.length >= DRIVE_LIMITS.depth) throw new DriveError(409, "DRIVE_TOO_DEEP");
    const item = await placeNamed(
      { academyId: ctx.academyId, space, parentId: folder.id, name: text, isFolder: true },
      (named) => DriveItem(ctx.academyId).create({ ...newItem({ space, parentId: folder.id, kind: "folder", user: ctx.user }), ...named })
    );
    return { item, space };
  });
};

/** 받을 수 있는 파일인지. 크기는 요청 머리의 값이고, 본문은 그 크기를 넘지 못한다(HTTP 규칙). */
export const assertAcceptable = (name, size) => {
  if (!Number.isSafeInteger(size) || size < 0) throw invalid("size");
  if (size > DRIVE_LIMITS.fileBytes) throw new DriveError(409, "LIMIT_FILE_SIZE");
  if (isExecutable(name)) throw new DriveError(409, "DRIVE_FILE_BLOCKED");
};

/** 새 버전으로 올릴 수 있는 파일인지: 같은 종류이고, 바꿀 수 있는 사람이다. */
const takesVersion = (item, rights, name) => item.kind === "file" && rights.change && item.ext === extensionOf(name);

/**
 * 올리기 전에 같은 이름이 있는지 본다.
 * @returns {Promise<{ name: string, id: string, canVersion: boolean }[]>} 이미 있는 것만
 */
export const findSameNames = async (ctx, { space: ref, parent, names }) => {
  if (!Array.isArray(names) || !names.length || names.length > DRIVE_LIMITS.batch) throw invalid("names");
  if (names.some((name) => typeof name !== "string")) throw invalid("names");
  const { space, folder } = await openTarget(ctx, { space: ref, parent });
  const keys = new Map(names.map((name) => [name, nameKeyOf(cleanName(name))]));
  const rows = await DriveItem(ctx.academyId)
    .find({ ...spaceQuery(space), parentId: folder.id, live: true, nameKey: { $in: [...keys.values()] } })
    .lean();
  const byKey = new Map(rows.map((row) => [row.nameKey, row]));
  return names.flatMap((name) => {
    const item = byKey.get(keys.get(name));
    return item ? [{ name, id: String(item._id), canVersion: takesVersion(item, rightsOn(space, item, ctx.user), name) }] : [];
  });
};

/** @param {{ space: string, parent?: string, name: string, size: number, keepBoth: boolean, body: Readable }} input */
export const uploadFile = async (ctx, { space: ref, parent, name, size, keepBoth, body }) => {
  const { space, folder } = await openTarget(ctx, { space: ref, parent });
  const text = cleanName(name);
  assertAcceptable(text, size);
  const ext = extensionOf(text);
  const item = await storeFile(
    { academyId: ctx.academyId, space, user: ctx.user, ext, size },
    (key) => putDriveFile({ key, ext, body }),
    async (version) => {
      // 보내는 동안 폴더가 버려지거나 지워졌으면 어디에도 보이지 않는 파일이 된다. 다시 보고, 없으면 올린 것을 되돌린다.
      await openFolder(ctx, space, parent);
      return placeNamed({ academyId: ctx.academyId, space, parentId: folder.id, name: text, isFolder: false, keepBoth }, (named) =>
        DriveItem(ctx.academyId).create({
          ...newItem({ space, parentId: folder.id, kind: "file", user: ctx.user }),
          ...named,
          _id: version.itemId,
          ext,
          size,
          key: version.key,
          versionId: version._id,
        })
      );
    }
  );
  return { item, space };
};

/** 이미 있는 파일의 내용을 새 버전으로 바꾼다. 앞 버전은 남는다. */
export const uploadVersion = async (ctx, id, { name, size, body }) => {
  const { item, space, rights } = await openItem(ctx, id);
  if (!rights.change) throw denied();
  if (!takesVersion(item, rights, name)) throw new DriveError(409, "DRIVE_KIND_MISMATCH");
  assertAcceptable(name, size);
  const last = await DriveVersion(ctx.academyId).findOne({ itemId: item._id }).sort({ number: -1 }).select("number").lean();
  try {
    const next = await storeFile(
      { academyId: ctx.academyId, space, user: ctx.user, itemId: item._id, number: last.number + 1, ext: item.ext, size },
      (key) => putDriveFile({ key, ext: item.ext, body }),
      async (version) => {
        const changed = await DriveItem(ctx.academyId).findOneAndUpdate(
          { _id: item._id, live: true, versionId: item.versionId },
          { $set: { size, key: version.key, versionId: version._id, modifiedAt: new Date(), modifiedByName: ctx.user.userName } },
          { new: true }
        );
        if (!changed) throw new DriveError(409, "DRIVE_CHANGED");
        return changed;
      }
    );
    return { item: next, space };
  } catch (err) {
    // 같은 파일에 두 사람이 동시에 새 버전을 올리면 번호가 겹친다. 하나만 받는다.
    if (err?.code === 11000) throw new DriveError(409, "DRIVE_CHANGED");
    throw err;
  }
};

export const renameItem = async (ctx, id, name) => {
  const { item, space, rights } = await openItem(ctx, id);
  if (!rights.change) throw denied();
  const isFolder = item.kind === "folder";
  const text = renamed(name, { isFolder, ext: item.ext });
  if (!isFolder && isExecutable(text)) throw new DriveError(409, "DRIVE_FILE_BLOCKED");
  // 확장자가 없던 파일은 이름을 바꾸며 생길 수 있다.
  const ext = isFolder ? "" : extensionOf(text);
  const next = await placeNamed({ academyId: ctx.academyId, space, parentId: item.parentId, name: text, isFolder }, (named) =>
    DriveItem(ctx.academyId).findOneAndUpdate({ _id: item._id, live: true, parentId: item.parentId }, { $set: { ...named, ext } }, { new: true })
  );
  if (!next) throw new DriveError(409, "DRIVE_CHANGED");
  return { item: next, space };
};
