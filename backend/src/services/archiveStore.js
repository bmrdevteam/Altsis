/**
 * 학생 기록(Archive) 저장은 모두 여기를 지난다.
 *
 * 기록은 학생마다 문서 하나이고 모든 항목이 암호화된 한 덩어리(data)라, DB가 한 항목만 바꿀 수 없다.
 * 그래서 읽고 고쳐 저장하되, 그사이 다른 저장이 있었으면(모델의 optimisticConcurrency가 VersionError로 알린다)
 * 최신 문서를 다시 읽고 같은 고침을 다시 얹는다. 다른 항목이든 같은 항목이든 먼저 저장한 글이 남는다.
 */

import { Archive } from "../models/Archive.js";
import { changeDocument } from "../utils/changeDocument.js";
import { recordArchiveHistory } from "./archiveHistory.js";
import { adoptRowIds, isArrayArchive, mergeArchiveData } from "./archiveMerge.js";

/** 409: 같은 기록 칸을 다른 사람이 먼저 다르게 저장함. 응답의 conflicts에 두 값이 있다 */
export const ARCHIVE_CONFLICT = "ARCHIVE_CONFLICT";
/** 503: 다른 기록 저장과 계속 겹쳐 저장하지 못함 */
export const ARCHIVE_SAVE_BUSY = "ARCHIVE_SAVE_BUSY";

/** 다른 저장과 계속 겹쳐 끝내 저장하지 못했다. */
export class ArchiveBusyError extends Error {
  constructor() {
    super(ARCHIVE_SAVE_BUSY);
    this.name = "ArchiveBusyError";
  }
}

/** 그 학생·학교 기록을 찾고, 없으면 빈 기록을 만든다. */
export const findOrCreateArchive = async (academyId, reg) =>
  (await Archive(academyId).findOne({ school: reg.school, user: reg.user })) ??
  Archive(academyId).create({
    user: reg.user,
    userId: reg.userId,
    userName: reg.userName,
    school: reg.school,
    schoolId: reg.schoolId,
    schoolName: reg.schoolName,
  });

/**
 * 기록 문서 하나를 고쳐 저장한다. 겹치면 다시 읽고 change를 다시 부르므로, change는 받은 data만 보고 정해야 한다.
 * @param {string} academyId
 * @param {unknown} archiveId
 * @param {(data: object) => object|null} change 새 data. null이면 저장하지 않는다
 * @param {{ first?: object }} [options] first: 이미 읽어 둔 문서(첫 시도에 쓴다)
 * @returns {Promise<object|null>} 마지막으로 읽은(저장했으면 저장한) 문서. 문서가 없으면 null
 */
export const changeArchive = (academyId, archiveId, change, { first } = {}) =>
  changeDocument({
    read: () => Archive(academyId).findById(archiveId),
    first,
    apply: (archive) => {
      const next = change(archive.data ?? {});
      if (next === null) return false;
      archive.data = next;
      return true;
    },
    busy: () => new ArchiveBusyError(),
  });

/**
 * 한 항목에 변경(changes)을 얹어 저장한다. 같은 칸이 겹치면 아무것도 저장하지 않고 충돌을 돌려준다.
 * changes 없이 data(항목 전체)만 온 저장은 새 화면을 아직 받지 않은 탭이다. 그 항목만 바꾸고 줄 번호를 잇는다.
 * 저장했으면 바뀐 것을 이력에 남긴다(services/archiveHistory.js).
 * @param {{ academyId: string, archive: object, item: object, changes?: object, data?: unknown, by: { user: object, via?: string } }} args
 *   archive: 권한을 보며 이미 읽은 문서, by: 고친 사람과 어디서 고쳤는지
 * @returns {Promise<{ archive: object|null, conflicts: object[] }>}
 */
export const saveArchiveItem = async ({ academyId, archive, item, changes, data, by }) => {
  const { label } = item;
  let conflicts = [];
  let before;
  const saved = await changeArchive(
    academyId,
    archive._id,
    (current) => {
      before = current[label];
      if (!changes) return { ...current, [label]: isArrayArchive(item) && Array.isArray(data) ? adoptRowIds(current[label], data) : data };
      const merged = mergeArchiveData(item, current[label], changes);
      conflicts = merged.conflicts;
      return conflicts.length ? null : { ...current, [label]: merged.next };
    },
    { first: archive }
  );
  if (saved && !conflicts.length) await recordArchiveHistory({ academyId, archive: saved, item, before, after: saved.data[label], by });
  return { archive: saved, conflicts };
};
