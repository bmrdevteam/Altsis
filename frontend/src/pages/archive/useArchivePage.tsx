import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "contexts/authContext";
import { isSchoolManager } from "utils/schoolManager";
import { TSchoolFormArchiveField } from "types/schools";
import { ROW_ID } from "./archiveChanges";
import { canEditArchiveItem } from "./archiveAccess";
import ArchiveHistoryPanel from "./ArchiveHistoryPanel";
import ArchiveToolbar from "./ArchiveToolbar";
import { ArchiveBulkLockBanner, useArchiveBulkLockStatus } from "./useArchiveBulkLock";
import useAlterArchiveRows from "./useAlterArchiveRows";
import useArchiveExcel from "./useArchiveExcel";
import useArchivePresence from "./useArchivePresence";
import useArchiveRecords, { ArchiveKind, ArchiveRow } from "./useArchiveRecords";

export type ArchiveViewProps = {
  pid: string;
  registrationList: any[];
  keyword?: string;
  onSearchChange?: (value: string) => void;
  visibleKeys?: Set<string>;
  fieldLabels?: string[];
  /** 제목 줄의 단추 자리 */
  toolbarSlot?: HTMLElement | null;
};

const NO_FIELDS: TSchoolFormArchiveField[] = [];

/** 관리 화면의 누적·단일 기록이 함께 쓰는 것: 자료, 권한, 엑셀, Alter, 함께 고치는 사람, 이력, 단추 줄 */
export default function useArchivePage({ pid, registrationList, visibleKeys, toolbarSlot }: ArchiveViewProps, kind: ArchiveKind) {
  const { currentSchool, currentUser } = useAuth();
  const item = currentSchool.formArchive?.find((one) => one.label === pid);
  const fields = item?.fields ?? NO_FIELDS;
  const isManager = isSchoolManager(currentUser, currentSchool?._id);
  // 교사 「보기만」 권한이면 글로만 보인다.
  const canEdit = canEditArchiveItem(item, isManager);

  const records = useArchiveRecords({ pid, kind, fields, registrationList });
  const ready = !records.isLoading && records.students.length > 0;
  const bulkStatus = useArchiveBulkLockStatus(currentSchool?._id, pid);
  const excel = useArchiveExcel({ school: currentSchool?._id, label: pid, kind, fields, records });
  const presence = useArchivePresence({
    school: currentSchool?._id,
    label: pid,
    enabled: canEdit,
    onSaved: (archiveId) => void records.refreshOne(archiveId),
  });
  useAlterArchiveRows({ label: pid, kind, fields, enabled: ready && canEdit && !bulkStatus.blocked && !item?.keepFromAi, records });

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyRow, setHistoryRow] = useState<{ archive: string; rowId: string; name: string } | null>(null);
  useEffect(() => setHistoryRow(null), [pid]);
  const showHistory = useCallback((row: ArchiveRow | null) => {
    setHistoryRow(row && { archive: row._id, rowId: row[ROW_ID], name: row.userName ?? "" });
    setHistoryOpen(true);
  }, []);

  const shownFields = useMemo(
    () => (visibleKeys ? fields.filter((field) => visibleKeys.has(field.label)) : fields),
    [fields, visibleKeys]
  );

  const focusCell = (row: ArchiveRow, field: string | null) =>
    presence.focusCell(field ? { archive: row._id, rowId: row[ROW_ID] ?? "", field } : null);

  const top = (
    <>
      {ready && canEdit && (
        <ArchiveToolbar
          slot={toolbarSlot}
          records={records}
          people={presence.people}
          history={{ open: historyOpen, onToggle: () => (historyOpen ? setHistoryOpen(false) : showHistory(null)) }}
          excel={isManager && item?.authManager === "viewAndEdit" ? { busy: excel.busy, onOpen: () => void excel.start() } : undefined}
        />
      )}
      <ArchiveBulkLockBanner blocked={bulkStatus.blocked} holderName={bulkStatus.holderName} />
    </>
  );
  const overlays = (
    <>
      {records.popups}
      {excel.popup}
      {historyOpen && ready && canEdit && (
        <ArchiveHistoryPanel
          label={pid}
          fields={fields}
          students={records.students}
          row={historyRow}
          base={records.base}
          onAllRows={() => setHistoryRow(null)}
          onClose={() => setHistoryOpen(false)}
          onUndo={records.undo}
        />
      )}
    </>
  );

  return { records, shownFields, canEdit, editors: presence.editors, focusCell, showHistory, top, overlays };
}
