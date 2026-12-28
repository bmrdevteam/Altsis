/**
 * 파일의 내용이 바뀌는 일: 새 버전 업로드, 편집기에서 저장, 옛 버전으로 복원. 그리고 그 기록.
 *
 * 셋 다 새 버전을 만들어 지금 버전으로 삼는다. 읽은 뒤 다른 사람이 먼저 바꿨으면(versionId가 다르면) 하지 않고 409를 준다.
 * 남기는 것은 처음 원본과 최근 30개다. 같은 사람이 잇달아 저장하면 10분마다 하나로 모은다.
 * 버전 기록은 고칠 수 있는 사람만 본다. 읽기만 하는 사람에게 지난 초안을 드러내지 않는다.
 */
import { copyToDrive, driveFileStream, driveFileUrl, putDriveFile } from "../../_s3/driveFiles.js";
import { DriveItem, DriveVersion } from "../../models/index.js";
import { idText, isId, openItem } from "./access.js";
import { DRIVE_LIMITS, DriveError, denied, invalid, notFound } from "./limits.js";
import { extensionOf } from "./names.js";
import { storeFile, tryDropVersion } from "./store.js";
import { assertAcceptable } from "./write.js";

/** 화면에 편집기가 있는 형식(frontend components/drive/driveKinds.ts와 같다) */
const EDITABLE = new Set(["xlsx", "pptx", "hwp", "hwpx", "html", "htm", "md", "markdown", "txt"]);
const LOST = /^[a-z]{1,20}:\d{1,5}$/;
const MAX_LOST = 30;
const DUPLICATE_KEY = 11000;

const changedMeanwhile = () => new DriveError(409, "DRIVE_CHANGED");

/** 고칠 수 있는 파일을 연다. */
const openEditable = async (ctx, id) => {
  const opened = await openItem(ctx, id);
  if (!opened.rights.edit) throw denied();
  return opened;
};

/** 이 저장이 앞 저장과 이어지는가: 같은 사람이 편집기에서 조금 전에 저장한 것 */
const continues = (last, user) =>
  last.how === "edit" && !last.original && idText(last.by) === idText(user) && Date.now() - new Date(last.since).getTime() < DRIVE_LIMITS.sameEditMs;

/** 기록에서 뺄 것: 이어진 저장이 대신한 앞 버전과, 30개를 넘긴 것 */
const tidyHistory = async (academyId, itemId, replaced) => {
  const versions = DriveVersion(academyId);
  const old = await versions.find({ itemId, pending: false, original: false }).sort({ number: -1 }).skip(DRIVE_LIMITS.versions).lean();
  const gone = [...(replaced ? [replaced] : []), ...old];
  if (!gone.length) return;
  // 먼저 pending으로 되돌려 놓는다. 여기서 끊겨도 기록에 보이지 않고, 하루 정리가 치운다.
  await versions.updateMany({ _id: { $in: gone.map(({ _id }) => _id) } }, { $set: { pending: true } });
  for (const version of gone) await tryDropVersion(academyId, version);
};

/** 새 버전을 지금 버전으로 바꾼다. */
const replaceContent = async (ctx, { item, space }, { size, record, apart = false }, put) => {
  const versions = DriveVersion(ctx.academyId);
  const [last, current] = await Promise.all([
    versions.findOne({ itemId: item._id }).sort({ number: -1 }).select("number").lean(),
    versions.findById(item.versionId).lean(),
  ]);
  const joined = !apart && record.how === "edit" && continues(current, ctx.user);
  const lost = [...new Set([...(joined ? current.lost ?? [] : []), ...(record.lost ?? [])])];
  try {
    const next = await storeFile(
      {
        academyId: ctx.academyId,
        space,
        user: ctx.user,
        itemId: item._id,
        number: last.number + 1,
        ext: item.ext,
        size,
        record: { ...record, since: joined ? current.since : new Date(), ...(lost.length ? { lost } : {}) },
      },
      put,
      async (version) => {
        const changed = await DriveItem(ctx.academyId).findOneAndUpdate(
          { _id: item._id, live: true, versionId: item.versionId },
          { $set: { size, key: version.key, versionId: version._id, indexed: false, modifiedAt: new Date(), modifiedByName: ctx.user.userName } },
          { new: true }
        );
        if (!changed) throw changedMeanwhile();
        return changed;
      }
    );
    await tidyHistory(ctx.academyId, item._id, joined ? current : null);
    return { item: next, space };
  } catch (err) {
    // 같은 파일에 두 사람이 동시에 저장하면 번호가 겹친다. 하나만 받는다.
    if (err?.code === DUPLICATE_KEY) throw changedMeanwhile();
    throw err;
  }
};

/** 컴퓨터의 파일을 새 버전으로 올린다. */
export const uploadVersion = async (ctx, id, { name, size, body }) => {
  const opened = await openEditable(ctx, id);
  if (opened.item.ext !== extensionOf(name)) throw new DriveError(409, "DRIVE_KIND_MISMATCH");
  assertAcceptable(name, size);
  return replaceContent(ctx, opened, { size, record: { how: "upload" } }, (key) => putDriveFile({ key, ext: opened.item.ext, body }));
};

const lostParts = (value) => {
  if (!value) return [];
  const parts = value.split(",");
  if (parts.length > MAX_LOST || !parts.every((part) => LOST.test(part))) throw invalid("lost");
  return parts;
};

/**
 * 편집기에서 저장한다.
 * @param {{ size: number, body: Readable, base: string, lost?: string, over?: boolean }} input
 *   base는 화면이 연 버전. 그사이 바뀌었으면 409이고, 화면은 고친 내용을 그대로 들고 있다.
 *   over는 그 409를 보고 덮기로 한 저장. 같은 사람이 다른 창에서 저장한 것이어도 앞 버전을 합쳐 없애지 않는다
 */
export const saveContent = async (ctx, id, { size, body, base, lost, over }) => {
  const opened = await openEditable(ctx, id);
  const { item } = opened;
  if (!EDITABLE.has(item.ext)) throw new DriveError(409, "DRIVE_NOT_EDITABLE");
  if (!isId(base)) throw invalid("base");
  if (idText(item.versionId) !== base) throw changedMeanwhile();
  assertAcceptable(item.name, size);
  if (size > DRIVE_LIMITS.editBytes) throw new DriveError(409, "DRIVE_EDIT_TOO_BIG");
  return replaceContent(ctx, opened, { size, record: { how: "edit", lost: lostParts(lost) }, apart: over }, (key) => putDriveFile({ key, ext: item.ext, body }));
};

/** 파일의 버전 하나. 지금 버전이 아니면 고칠 수 있는 사람만 연다. */
const openVersion = async (ctx, id, ref) => {
  const opened = await openItem(ctx, id);
  const { item, rights } = opened;
  if (item.kind !== "file") throw notFound();
  if (!ref || ref === idText(item.versionId)) return { ...opened, version: { key: item.key, size: item.size } };
  if (!rights.edit) throw denied();
  const version = isId(ref) ? await DriveVersion(ctx.academyId).findOne({ _id: ref, itemId: item._id, pending: false }).lean() : null;
  if (!version) throw notFound();
  return { ...opened, version };
};

/** 옛 버전의 내용으로 새 버전을 만든다. 그 뒤의 기록은 그대로 남는다. */
export const restoreVersion = async (ctx, id, ref) => {
  const { version, ...opened } = await openVersion(ctx, id, ref);
  if (!opened.rights.edit) throw denied();
  if (!version._id) throw changedMeanwhile(); // 이미 지금 버전이다
  const record = { how: "restore", restoredFrom: version.createdAt, lost: version.lost };
  return replaceContent(ctx, opened, { size: version.size, record }, (key) => copyToDrive({ from: version.key, key, ext: opened.item.ext }));
};

export const listVersions = async (ctx, id) => {
  const { item } = await openEditable(ctx, id);
  const rows = await DriveVersion(ctx.academyId).find({ itemId: item._id, pending: false }).sort({ number: -1 }).lean();
  return {
    versions: rows.map((row) => ({
      id: idText(row),
      current: idText(row) === idText(item.versionId),
      savedAt: row.createdAt,
      byName: row.byName || (row.original ? item.createdByName : item.modifiedByName),
      how: row.how ?? "upload",
      original: row.original,
      size: row.size,
      lost: row.lost ?? [],
      ...(row.restoredFrom ? { restoredFrom: row.restoredFrom } : {}),
    })),
  };
};

/** 내려받거나 브라우저에서 여는 잠깐 쓰는 주소. */
export const signItem = async (ctx, id, { view, version: ref }) => {
  const { item, version } = await openVersion(ctx, id, ref);
  const url = driveFileUrl({ key: version.key, ext: item.ext, name: item.name, view });
  if (!url) throw new DriveError(409, "DRIVE_NOT_VIEWABLE");
  return { preSignedUrl: url };
};

/** 화면의 편집기가 읽는 내용. */
export const openContent = async (ctx, id, ref) => {
  const { version } = await openVersion(ctx, id, ref);
  return { size: version.size, stream: driveFileStream(version.key) };
};
