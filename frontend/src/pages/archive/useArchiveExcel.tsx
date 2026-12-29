import i18n from "i18n";
import { useState } from "react";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { TSchoolFormArchiveField } from "types/schools";
import { diffObject, diffRows } from "./archiveChanges";
import { ArchiveFile, mergeArchiveFile } from "./archiveExcelFile";
import { overLimits } from "./archiveLimits";
import ExcelPopup from "./tab/ExcelPopup";
import { useArchiveExcelBulkLock } from "./useArchiveBulkLock";
import { ArchiveKind, ArchiveRecords, ArchiveRow } from "./useArchiveRecords";

type Options = { school?: string; label: string; kind: ArchiveKind; fields: TSchoolFormArchiveField[]; records: ArchiveRecords };

/** 알림에 적는 넘친 칸의 수 */
const SHOWN = 5;

/** 엑셀에서 넘게 쓴 글. 넘친 것이 있으면 하나도 저장하지 않는다. */
const overLimitText = (rows: ArchiveRow[], base: ArchiveRow[], kind: ArchiveKind, fields: TSchoolFormArchiveField[]) => {
  const changesOf = (row: ArchiveRow) =>
    kind === "array"
      ? diffRows(base.filter((one) => one._id === row._id && one._rowId === row._rowId), [row], fields)
      : diffObject(base.find((one) => one._id === row._id), row, fields);
  const over = rows.flatMap((row) => {
    const changes = changesOf(row);
    return changes ? overLimits(changes, fields).map((one) => ({ ...one, name: row.userName })) : [];
  });
  if (!over.length) return "";
  const lines = over.slice(0, SHOWN).map((one) => `${one.name} · ${one.field} ${one.bytes} / ${one.maxBytes} byte`);
  return [i18n.t(over.length === 1 ? "pages:archive.excel.tooLongOne" : "pages:archive.excel.tooLongMany", { n: over.length }), ...lines].join("\n");
};

/** 엑셀로 한꺼번에 고치기: 다른 사람의 저장을 잠그고, 최신 기록을 읽어 양식을 만들고, 받은 줄을 저장한다. */
export default function useArchiveExcel({ school, label, kind, fields, records }: Options) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useArchiveExcelBulkLock(school, label, () => setOpen(false));

  const start = async () => {
    if (busy || open || !school || !label) return;
    setBusy(true);
    try {
      await lock.acquire();
      // 여는 동안 고친 글이 있으면 엑셀이 덮지 않게 창을 열지 않는다.
      if ((await records.load()) && !records.isDirty()) setOpen(true);
      else await lock.onPopupClosed();
    } catch (err) {
      ALERT_ERROR(err);
      await lock.onPopupClosed();
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    setOpen(false);
    void lock.onPopupClosed();
  };

  const apply = (file: ArchiveFile) => {
    const merged = mergeArchiveFile(kind, file, records.current().base, fields);
    const studentOf = new Map(records.students.map((student) => [student._id, student]));
    const rows = merged.rows.map((row) => ({ ...row, ...studentOf.get(row._id) }));
    const problem = overLimitText(rows, merged.base, kind, fields);
    if (problem) return alert(problem);
    lock.holdForSave();
    records.replaceSheet({ rows, base: merged.base });
    setOpen(false);
    void records.save("excel").finally(() => void lock.finishSave());
  };

  const popup = open && (
    <ExcelPopup
      type={kind}
      setPopupActive={close}
      onApply={apply}
      fields={fields}
      pid={label}
      rows={records.rows}
      archiveList={kind === "array" ? records.students : records.rows}
    />
  );
  return { busy, start, popup };
}
