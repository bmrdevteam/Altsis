import i18n from "i18n";
import { formatShortDateTime } from "i18n/format";
import { useCallback, useEffect, useRef, useState } from "react";
import _ from "lodash";
import Svg from "assets/svg/Svg";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useArchiveHistoryAPI, { TArchiveHistory, TArchiveHistoryEntry } from "hooks/useArchiveHistoryAPI";
import { TSchoolFormArchiveField } from "types/schools";
import { ArchiveChanges, ROW_ID } from "./archiveChanges";
import { cellText, rowText } from "./archiveText";
import { ArchiveRow, ArchiveStudent } from "./useArchiveRecords";
import style from "./archiveHistory.module.scss";

type Props = {
  label: string;
  fields: TSchoolFormArchiveField[];
  students: ArchiveStudent[];
  /** 이 줄의 이력만. 없으면 고른 학생 모두 */
  row: { archive: string; rowId: string; name: string } | null;
  /** 저장된 값. 바뀌면 이력을 다시 읽는다 */
  base: ArchiveRow[];
  onAllRows: () => void;
  onClose: () => void;
  onUndo: (archiveId: string, changes: ArchiveChanges) => Promise<boolean>;
};

/**
 * 이력 하나를 되돌리는 변경. 되돌릴 수 없으면 null(줄 추가, 양식에서 없앤 칸, 지금 없는 줄).
 * 그새 다른 값이 되었으면 저장할 때 두 글을 보여 주고 고르게 한다.
 * @param rows 이 기록에 지금 저장된 줄
 * @param labels 지금 양식의 칸. 없앤 칸을 보내면 서버가 저장 전체를 거절한다
 */
export const undoChanges = (entry: TArchiveHistoryEntry, rows: ArchiveRow[], labels: string[]): ArchiveChanges | null => {
  const stored = rows.find((one) => one[ROW_ID] === entry.rowId);
  if (entry.kind === "edit") {
    const { rowId, field, before, after } = entry;
    if (!stored || !labels.includes(field)) return null;
    // 그사이 줄이 지워져 되살리게 되어도 다른 칸이 비지 않게 줄 전체를 함께 보낸다.
    return { edited: [{ rowId, base: { ..._.pick(stored, labels), [field]: after }, values: { [field]: before } }], added: [], removed: [] };
  }
  if (entry.kind === "remove" && !stored) {
    return { edited: [], added: [{ rowId: entry.rowId, values: _.pick(entry.values, labels) }], removed: [] };
  }
  return null;
};

/** 고치기 전과 뒤의 글. 빈 쪽은 보이지 않는다 */
const sidesOf = (entry: TArchiveHistoryEntry, labels: string[]): [string, string] => {
  const shown = (value: any) => (value === null || value === undefined || value === "" ? "" : cellText(value));
  if (entry.kind === "edit") return [shown(entry.before), shown(entry.after)];
  const text = rowText(_.pick(entry.values, labels));
  return entry.kind === "add" ? ["", text] : [text, ""];
};

const VIA = {
  excel: "pages:archive.history.excel",
  undo: "pages:archive.history.undone",
  alter: "pages:archive.history.alter",
} as const;

/** 누가 언제 무엇을 고쳤는지. 되돌리기도 새 저장으로 남는다. */
const ArchiveHistoryPanel = ({ label, fields, students, row, base, onAllRows, onClose, onUndo }: Props) => {
  const { RArchiveHistory } = useArchiveHistoryAPI();
  const api = useRef(RArchiveHistory);
  api.current = RArchiveHistory;
  const [list, setList] = useState<TArchiveHistory[]>();
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const turn = useRef(0);

  const read = useCallback(
    async (before?: string) => {
      const mine = ++turn.current;
      const of = row ? students.filter((one) => one._id === row.archive) : students;
      try {
        const found = await api.current({
          registrations: of.map((one) => one.registration),
          label,
          ...(row ? { rowId: row.rowId } : {}),
          ...(before ? { before } : {}),
        });
        if (mine !== turn.current) return;
        setList((prev) => (before ? [...(prev ?? []), ...found.history] : found.history));
        setMore(found.more);
      } catch (err) {
        if (mine === turn.current) ALERT_ERROR(err);
      }
    },
    [label, row, students]
  );
  useEffect(() => void read(), [read, base]);

  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const undo = async (archive: string, changes: ArchiveChanges) => {
    setBusy(true);
    await onUndo(archive, changes);
    setBusy(false);
  };

  const nameOf = (archive: string) => students.find((one) => one._id === archive)?.userName ?? "";
  const labels = fields.map((field) => field.label);

  const entryOf = (one: TArchiveHistory, entry: TArchiveHistoryEntry, index: number) => {
    const changes = undoChanges(entry, base.filter((row) => row._id === one.archive), labels);
    const what =
      entry.kind === "edit"
        ? entry.field
        : i18n.t(entry.kind === "add" ? "pages:archive.history.rowAdded" : "pages:archive.history.rowRemoved");
    const [was, now] = sidesOf(entry, labels);
    return (
      <div key={index} className={style.entry}>
        <div className={style.what}>{[nameOf(one.archive), what].filter(Boolean).join(" · ")}</div>
        {was && <del>{was}</del>}
        {now && <ins>{now}</ins>}
        {changes && (
          <button type="button" className={style.undo} disabled={busy} onClick={() => void undo(one.archive, changes)}>
            {i18n.t(entry.kind === "edit" ? "pages:archive.history.undo" : "pages:archive.history.restore")}
          </button>
        )}
      </div>
    );
  };

  return (
    <aside className={style.panel} data-archive-history="" aria-label={i18n.t("pages:archive.history.title")}>
      <header>
        <h3>{i18n.t("pages:archive.history.title")}</h3>
        {row && (
          <button type="button" className={style.chip} onClick={onAllRows}>
            {i18n.t("pages:archive.history.rowOf", { name: row.name })}
            <Svg type="x" width="12px" height="12px" />
          </button>
        )}
        <button type="button" className={style.close} aria-label={i18n.t("pages:archive.history.close")} onClick={onClose}>
          <Svg type="x" width="18px" height="18px" />
        </button>
      </header>
      <div className={style.log}>
        {list?.map((one) => (
          <article key={one._id}>
            <div className={style.who}>
              <b>{one.byName}</b>
              {one.via && <span>{i18n.t(VIA[one.via])}</span>}
              <time dateTime={one.createdAt}>{formatShortDateTime(one.createdAt)}</time>
            </div>
            {one.entries.map((entry, index) => entryOf(one, entry, index))}
          </article>
        ))}
        {list && !list.length && <p>{i18n.t("pages:archive.history.empty")}</p>}
        {more && (
          <button type="button" className={style.undo} onClick={() => void read(list?.[list.length - 1]?.createdAt)}>
            {i18n.t("pages:archive.history.more")}
          </button>
        )}
      </div>
    </aside>
  );
};

export default ArchiveHistoryPanel;
