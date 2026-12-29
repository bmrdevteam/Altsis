/**
 * 자료 파일을 학원 백업에 담는다. 폴더·파일·버전의 목록과 파일 내용을 함께 둔다(_s3/driveBackupFiles.js).
 * 휴지통에 있는 것은 담지 않는다. 찾기용 글과 작은 그림도 담지 않는다(글은 되살릴 때 다시 뽑는다).
 */
import {
  backupKeyOf,
  copyToBackup,
  deleteBackupList,
  listBackupFiles,
  listBackupTitles,
  readBackupList,
  readBackupSummary,
  writeBackupList,
} from "../../_s3/driveBackupFiles.js";
import { deleteDriveFiles } from "../../_s3/driveFiles.js";
import { logger } from "../../log/logger.js";
import { DriveItem, DriveVersion } from "../../models/index.js";
import { inLanes } from "../../utils/inLanes.js";
import { idText } from "./access.js";
import { alone, jobStatus, startJob } from "./backupJob.js";
import { DRIVE_BACKUP_TITLE, DriveError } from "./limits.js";

/** 함께 복사하는 파일 수 */
export const COPY_LANES = 8;
/** 복사하는 사이 바뀐 파일을 다시 읽는 횟수 */
const MAX_ROUNDS = 4;
/** 어느 목록에도 없는 파일을 지우기까지. 같은 버킷을 쓰는 다른 서버가 백업하는 중일 수 있다. */
const UNUSED_MS = 24 * 60 * 60 * 1000;

/** 항목 id → 버전들 */
export const groupByItem = (versions) => {
  const groups = new Map();
  for (const version of versions) {
    const id = idText(version.itemId);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(version);
  }
  return groups;
};

/** 살아 있는 항목과 그 버전. ids를 주면 그 항목만. */
const readAlive = async (academyId, ids) => {
  const items = await DriveItem(academyId).find({ live: true, ...(ids ? { _id: { $in: ids } } : {}) }).select("-thumbOf").lean();
  const versions = await DriveVersion(academyId).find(ids ? { itemId: { $in: ids } } : {}).lean();
  return { items, byItem: groupByItem(versions) };
};

/** 위 폴더가 모두 살아 있는 것만. 휴지통에 든 폴더의 안쪽은 live가 true로 남아 있다. */
const reachable = (items) => {
  const byId = new Map(items.map((item) => [idText(item._id), item]));
  const known = new Map();
  const isOpen = (item) => {
    if (!item) return false;
    if (!item.parentId) return true;
    const id = idText(item._id);
    if (!known.has(id)) {
      known.set(id, false); // 고리면 닫힌 것으로 본다
      known.set(id, isOpen(byId.get(idText(item.parentId))));
    }
    return known.get(id);
  };
  return items.filter((item) => isOpen(item));
};

/** 복사할 버전: 기록에 있는 것과 지금 버전. 막 저장한 것은 지금 버전인데도 아직 pending이다. */
const versionsOf = (item, byItem) =>
  (byItem.get(idText(item._id)) ?? []).filter((version) => !version.pending || idText(version._id) === idText(item.versionId));

/** 어느 백업도 쓰지 않는 파일을 치운다. 목록을 하나라도 읽지 못하면 던지고 아무것도 지우지 않는다. */
const sweep = async (academyId, now = Date.now()) => {
  const used = new Set();
  for (const title of await listBackupTitles(academyId)) {
    const list = await readBackupList(academyId, title);
    list?.versions.forEach(({ key }) => used.add(backupKeyOf(academyId, key)));
  }
  const files = await listBackupFiles(academyId);
  await deleteDriveFiles([...files].filter(([key, copiedAt]) => !used.has(key) && now - copiedAt.getTime() > UNUSED_MS).map(([key]) => key));
};

/** 치우기는 다음 백업이나 삭제 때 다시 한다. 여기서 던지면 다 된 일이 실패로 보인다. */
const trySweep = (academyId) => sweep(academyId).catch((err) => logger.error(`drive backup sweep failed (${academyId}): ${err.message}`));

const makeBackup = async (academyId, title, report) => {
  const items = [];
  const versions = [];
  const stored = await listBackupFiles(academyId);
  let done = 0;
  let total = 0;
  let again = null;
  for (let round = 0; round < MAX_ROUNDS && (round === 0 || again.length); round += 1) {
    const { items: found, byItem } = await readAlive(academyId, again);
    // 다시 읽은 것은 몇 개뿐이라 위 폴더가 함께 오지 않는다. 처음에 이미 걸렀다.
    const rows = round === 0 ? reachable(found) : found;
    const files = rows.filter((item) => item.kind === "file").map((item) => ({ item, versions: versionsOf(item, byItem) }));
    const wanted = files.flatMap((file) => file.versions);
    const lost = new Set();
    total += wanted.length;
    await inLanes(wanted, COPY_LANES, async ({ key }) => {
      if (!stored.has(backupKeyOf(academyId, key))) {
        if (await copyToBackup(academyId, key)) stored.set(backupKeyOf(academyId, key), new Date());
        else lost.add(key);
      }
      done += 1;
      report(done, total);
    });
    items.push(...rows.filter((item) => item.kind === "folder"));
    again = [];
    for (const file of files) {
      const kept = file.versions.filter(({ key }) => !lost.has(key));
      if (kept.some((version) => idText(version._id) === idText(file.item.versionId))) {
        items.push(file.item);
        versions.push(...kept.map((version) => ({ ...version, pending: false })));
      } else again.push(file.item._id);
    }
  }
  const files = items.filter((item) => item.kind === "file").length;
  const bytes = versions.reduce((sum, version) => sum + version.size, 0);
  await writeBackupList(academyId, title, { items, versions }, { files, bytes });
  // 목록을 적기 전에 다른 서버가 치운 파일이 있으면 다시 복사한다. 이제는 목록에 있으니 치우지 않는다.
  const after = await listBackupFiles(academyId);
  await inLanes(
    versions.filter(({ key }) => !after.has(backupKeyOf(academyId, key))),
    COPY_LANES,
    ({ key }) => copyToBackup(academyId, key)
  );
  await trySweep(academyId);
  return { files, bytes, missing: again.length };
};

/** 백업을 뒤에서 시작한다. 이미 도는 일이 있으면 409. */
export const startDriveBackup = (academyId, title) =>
  startJob(academyId, { kind: "backup", title }, (report) => makeBackup(academyId, title, report));

/**
 * 백업을 지울 때 자료의 목록도 지우고, 남은 백업이 쓰지 않는 파일을 치운다.
 * 만드는 중인 백업이면 409. 지운 뒤에 목록이 생기면 보이지 않는 채로 파일을 붙든다.
 */
export const removeDriveBackup = async (academyId, title) => {
  if (!DRIVE_BACKUP_TITLE.test(title)) return;
  const job = await jobStatus(academyId);
  if (job?.state === "running" && job.title === title) throw new DriveError(409, "DRIVE_BACKUP_BUSY");
  if (!(await readBackupSummary(academyId, title))) return;
  await alone(academyId, async () => {
    await deleteBackupList(academyId, title);
    await trySweep(academyId);
  });
};

/** 화면에 보일 것: 마지막 일의 상태와, 이름을 주면 그 백업에 든 파일 수와 크기. 파일 이름은 주지 않는다. */
export const viewDriveBackup = async (academyId, title) => ({
  job: await jobStatus(academyId),
  backup: DRIVE_BACKUP_TITLE.test(title ?? "") ? await readBackupSummary(academyId, title) : null,
});
