/**
 * 학원 백업에서 자료를 되살린다. 사라진 것만 채우고, 지금 있는 자료는 바꾸거나 지우지 않는다(다른 데이터의 복구와 다르다).
 *  - 항목이 없으면 버전까지 다시 만들고, 이름이 겹치면 「(2)」를 붙인다. 위 폴더가 없으면 맨 위에 놓는다.
 *  - 항목은 있는데 파일 내용이 저장소에서 사라졌으면 내용을 도로 채운다.
 *  - 휴지통에 있는 것은 그대로 둔다. 주인이 휴지통에서 복원할 수 있다.
 * 중간에 끊겨도 다시 돌리면 남은 것만 한다.
 */
import { backupKeyOf, listBackupFiles, listDriveFiles, readBackupList, readBackupSummary } from "../../_s3/driveBackupFiles.js";
import { copyToDrive } from "../../_s3/driveFiles.js";
import { Board, DriveItem, DriveVersion, User } from "../../models/index.js";
import { inLanes } from "../../utils/inLanes.js";
import { assertAndIncrementStorage } from "../academyStorage.js";
import { idText } from "./access.js";
import { COPY_LANES, groupByItem } from "./backup.js";
import { startJob } from "./backupJob.js";
import { DRIVE_BACKUP_TITLE, DriveError } from "./limits.js";
import { extensionOf } from "./names.js";
import { placeNamed } from "./place.js";
import { dropVersion, tryDropVersion } from "./store.js";
import { queueText } from "./text.js";
import { fitsDepth, pathOf } from "./tree.js";

const restoreFile = ({ from, key }) => copyToDrive({ from, key, ext: extensionOf(key) });

/** 기록은 있는데 저장소에 없는 파일을 백업에서 채운다. @returns {Promise<number>} 채운 수 */
const repairFiles = async (academyId, stored) => {
  const here = await listDriveFiles(academyId);
  const versions = await DriveVersion(academyId).find({ pending: false }).select("key").lean();
  const broken = versions.filter(({ key }) => !here.has(key) && stored.has(backupKeyOf(academyId, key)));
  await inLanes(broken, COPY_LANES, ({ key }) => restoreFile({ from: backupKeyOf(academyId, key), key }));
  return broken.length;
};

/** 주인(계정·보드)이 아직 있는 자리의 id */
const livingSpaces = async (academyId, items) => {
  const idsOf = (type) => [...new Set(items.filter((item) => item.spaceType === type).map((item) => item.spaceId))];
  const [users, boards] = await Promise.all([
    User(academyId).find({ _id: { $in: idsOf("user") } }).select("_id").lean(),
    Board(academyId).find({ _id: { $in: idsOf("board") } }).select("_id").lean(),
  ]);
  return new Set([...users, ...boards].map(idText));
};

/** 되살릴 항목 아래에 함께 되살릴 것을 층마다(services/drive/tree.js levelsBelow와 같은 모양). */
const levelsIn = (item, childrenOf) => {
  const levels = [];
  let next = childrenOf.get(idText(item._id)) ?? [];
  while (next.length) {
    levels.push(next);
    next = next.flatMap((child) => childrenOf.get(idText(child._id)) ?? []);
  }
  return levels;
};

/** 폴더가 그 안의 것보다 먼저 오게 늘어놓는다. */
const parentsFirst = (items, childrenOf) => {
  const ids = new Set(items.map((item) => idText(item._id)));
  const tops = items.filter((item) => !ids.has(idText(item.parentId)));
  return tops.flatMap((item) => [item, ...levelsIn(item, childrenOf).flat()]);
};

/** 놓을 폴더. 이번에 되살린 폴더이거나, 지금 열리는 폴더이고 깊이가 맞을 때만 그 안이다. 아니면 맨 위(null). */
const findHome = async (academyId, item, restored, childrenOf) => {
  if (!item.parentId) return null;
  if (restored.has(idText(item.parentId))) return item.parentId;
  const folder = await DriveItem(academyId).findOne({ _id: item.parentId, live: true, kind: "folder" }).select("parentId").lean();
  const path = folder && (await pathOf(academyId, folder));
  return path && fitsDepth({ path: [...path, folder] }, item, levelsIn(item, childrenOf)) ? item.parentId : null;
};

/** 항목을 만든다. 처음 만든 날과 수정한 날은 그대로다. */
const createItem = (academyId, item, parentId) =>
  placeNamed(
    { academyId, space: { type: item.spaceType, id: item.spaceId }, parentId, name: item.name, isFolder: item.kind === "folder", keepBoth: true },
    (named) => DriveItem(academyId).create({ ...item, ...named, parentId, indexed: false })
  );

/** 파일 하나를 버전까지 되살린다. store.js의 storeFile처럼 pending으로 먼저 적어, 끊겨도 하루 정리가 치운다. */
const createFile = async (academyId, item, versions, parentId) => {
  const model = DriveVersion(academyId);
  // 지난번에 하다 끊긴 것
  for (const left of await model.find({ itemId: item._id }).lean()) await dropVersion(academyId, left);
  const size = versions.reduce((sum, version) => sum + version.size, 0);
  const made = await model.insertMany(versions.map((version) => ({ ...version, pending: true, counted: false, createdAt: new Date() })));
  let counted = false;
  let result;
  try {
    await assertAndIncrementStorage(academyId, size);
    counted = true;
    await model.updateMany({ itemId: item._id }, { $set: { counted } });
    for (const { key } of versions) await restoreFile({ from: backupKeyOf(academyId, key), key });
    result = await createItem(academyId, item, parentId);
  } catch (err) {
    for (const { _id, key, size: bytes } of made) await tryDropVersion(academyId, { _id, key, size: bytes, counted });
    throw err;
  }
  // createdAt은 mongoose가 바꾸지 못하게 막는다. 화면의 「저장한 때」라서 되돌려 놓는다.
  await model.collection.bulkWrite(
    made.map(({ _id }, at) => ({ updateOne: { filter: { _id }, update: { $set: { pending: false, createdAt: new Date(versions[at].createdAt) } } } }))
  );
  queueText(academyId, result);
};

const restore = async (academyId, title, report) => {
  const list = await readBackupList(academyId, title);
  const stored = await listBackupFiles(academyId);
  const repaired = await repairFiles(academyId, stored);
  const existing = await DriveItem(academyId).find({ _id: { $in: list.items.map((item) => item._id) } }).select("live").lean();
  const here = new Map(existing.map((item) => [idText(item), item.live]));
  const gone = list.items.filter((item) => !here.has(item._id));
  const spaces = await livingSpaces(academyId, gone);
  const housed = gone.filter((item) => spaces.has(item.spaceId));

  const versionsOf = groupByItem(list.versions.filter(({ key }) => stored.has(backupKeyOf(academyId, key))));
  const isWhole = (item) => (versionsOf.get(item._id) ?? []).some((version) => version._id === item.versionId);
  const childrenOf = new Map();
  for (const item of housed) {
    const parent = idText(item.parentId);
    if (!childrenOf.has(parent)) childrenOf.set(parent, []);
    childrenOf.get(parent).push(item);
  }

  const ordered = parentsFirst(housed, childrenOf);
  const files = ordered.filter((item) => item.kind === "file");
  const ready = files.filter(isWhole);
  const restored = new Set();
  for (const folder of ordered.filter((item) => item.kind === "folder")) {
    await createItem(academyId, folder, await findHome(academyId, folder, restored, childrenOf));
    restored.add(folder._id);
  }
  let done = 0;
  await inLanes(ready, COPY_LANES, async (file) => {
    await createFile(academyId, file, versionsOf.get(file._id), await findHome(academyId, file, restored, childrenOf));
    done += 1;
    report(done, ready.length);
  });
  const isFile = (item) => item.kind === "file";
  return {
    restored: done,
    repaired,
    kept: list.items.filter((item) => isFile(item) && here.get(item._id)).length,
    trashed: existing.filter((item) => !item.live).length,
    homeless: gone.filter((item) => isFile(item) && !spaces.has(item.spaceId)).length,
    missing: files.length - ready.length,
  };
};

/** 되살리기를 뒤에서 시작한다. 그 백업에 자료가 없으면 404, 이미 도는 일이 있으면 409. */
export const startDriveRestore = async (academyId, title) => {
  if (!DRIVE_BACKUP_TITLE.test(title) || !(await readBackupSummary(academyId, title))) throw new DriveError(404, "DRIVE_BACKUP_MISSING");
  return startJob(academyId, { kind: "restore", title }, (report) => restore(academyId, title, report));
};
