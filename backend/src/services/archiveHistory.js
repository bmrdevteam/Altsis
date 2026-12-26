/**
 * 학생 기록의 변경 이력: 저장한 값의 앞뒤를 견줘 남기고, 고칠 수 있는 사람에게만 보인다.
 *
 * 기록 저장은 모두 services/archiveStore.saveArchiveItem을 지나므로 화면·엑셀·Alter가 고친 것이 다 남는다.
 * 보낸 변경이 아니라 저장된 값으로 견준다. 다른 사람 글과 합쳐지거나 이미 같은 값이던 칸은 고친 것이 아니다.
 * 되돌리기는 이력을 바꾸지 않는다. 화면이 옛 값을 새 저장으로 보내고, 그것도 이력에 남는다.
 */

import _ from "lodash";
import { logger } from "../log/logger.js";
import { ArchiveHistory } from "../models/ArchiveHistory.js";
import { isArrayArchive, ROW_ID, sameCell, withRowIds } from "./archiveMerge.js";

const VIAS = new Set(["excel", "undo", "alter"]);
export const HISTORY_PAGE = 50;

const cellsOf = (row) => _.omitBy(_.omit(row, ROW_ID), (value) => value === undefined || value === null || value === "");

const editsOf = (before, after, rowId) =>
  _.without(_.union(Object.keys(before), Object.keys(after)), ROW_ID)
    .filter((field) => !sameCell(before[field], after[field]))
    .map((field) => ({ kind: "edit", ...(rowId ? { rowId } : {}), field, before: before[field] ?? null, after: after[field] ?? null }));

/**
 * 저장 앞뒤 값에서 바뀐 것.
 * @param {{ dataType?: string }} item 기록 양식 항목
 * @returns {Array<{ kind: "edit", rowId?: string, field: string, before: unknown, after: unknown }
 *   | { kind: "add"|"remove", rowId: string, values: object }>}
 */
export const archiveHistoryEntries = (item, before, after) => {
  if (!isArrayArchive(item)) return editsOf(_.isPlainObject(before) ? before : {}, _.isPlainObject(after) ? after : {});
  const old = new Map(withRowIds(before).map((row) => [row[ROW_ID], row]));
  const entries = [];
  for (const row of withRowIds(after)) {
    const rowId = row[ROW_ID];
    const was = old.get(rowId);
    old.delete(rowId);
    if (was) entries.push(...editsOf(was, row, rowId));
    else entries.push({ kind: "add", rowId, values: cellsOf(row) });
  }
  for (const [rowId, row] of old) entries.push({ kind: "remove", rowId, values: cellsOf(row) });
  return entries;
};

/**
 * 저장 하나를 이력에 남긴다. 기록은 이미 저장됐으므로, 남기지 못해도 저장을 실패로 만들지 않고 로그에 적는다.
 * @param {{ academyId: string, archive: object, item: object, before: unknown, after: unknown, by: { user: object, via?: string } }} args
 */
export const recordArchiveHistory = async ({ academyId, archive, item, before, after, by }) => {
  try {
    const entries = archiveHistoryEntries(item, before, after);
    if (!entries.length) return;
    await ArchiveHistory(academyId).create({
      archive: archive._id,
      school: archive.school,
      label: item.label,
      rowIds: _.uniq(entries.map((one) => one.rowId).filter(Boolean)),
      entries,
      by: by.user._id,
      byName: by.user.userName || by.user.userId || "",
      via: VIAS.has(by.via) ? by.via : "",
    });
  } catch (err) {
    logger.error(`archive history not recorded (${archive?._id}): ${err?.message || err}`);
  }
};

/**
 * 새것부터 한 쪽. 누가 볼 수 있는지는 부르는 쪽(controllers/archiveHistories.js)이 archives를 거르며 정한다.
 * @param {{ academyId: string, archives: unknown[], label: string, rowId?: string, before?: Date }} args before: 이 시각보다 앞선 것만
 * @returns {Promise<{ history: object[], more: boolean }>}
 */
export const listArchiveHistory = async ({ academyId, archives, label, rowId, before }) => {
  const docs = await ArchiveHistory(academyId)
    .find({
      archive: { $in: archives },
      label,
      ...(rowId ? { rowIds: rowId } : {}),
      ...(before ? { createdAt: { $lt: before } } : {}),
    })
    .sort({ createdAt: -1 })
    .limit(HISTORY_PAGE + 1);
  return {
    more: docs.length > HISTORY_PAGE,
    history: docs.slice(0, HISTORY_PAGE).map((doc) => ({
      _id: doc._id,
      archive: doc.archive,
      byName: doc.byName,
      by: doc.by,
      via: doc.via,
      createdAt: doc.createdAt,
      entries: rowId ? doc.entries.filter((one) => one.rowId === rowId) : doc.entries,
    })),
  };
};

/** 기록을 완전히 지울 때 이력도 지운다. label이 없으면 그 학교 전부. */
export const removeArchiveHistory = (academyId, school, label) =>
  ArchiveHistory(academyId).deleteMany({ school, ...(label === undefined ? {} : { label }) });
