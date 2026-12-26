import i18n from "i18n";
import { useMemo, useRef, useState } from "react";
import _ from "lodash";
import Svg from "assets/svg/Svg";
import { naturalCompare } from "components/tableV2/naturalSort";
import FilePreviewModal from "pages/boards/altBoard/FilePreviewModal";
import { TSchoolFormArchiveField } from "types/schools";
import { matchesArchiveKeyword } from "../useArchiveListFilter";
import { ArchiveRow, ArchiveStudent, ROW_KEY } from "../useArchiveRecords";
import useArchiveFileUrl from "../useArchiveFileUrl";
import useStableActions from "../useStableActions";
import { TArchiveFile } from "../useArchiveUpload";
import ArchiveTableRow, { RowActions } from "./ArchiveTableRow";
import ColumnHead from "./ColumnHead";
import { CellEditor } from "./EditorTag";
import NewRow from "./NewRow";
import useColumnWidths, { ArchiveColumn } from "./useColumnWidths";
import { fitColumn } from "./fitColumn";
import style from "./archiveTable.module.scss";

type Props = {
  /** 기록 항목 이름 */
  label: string;
  /** 보일 칸. 바뀌지 않았으면 같은 배열을 넘긴다 */
  fields: TSchoolFormArchiveField[];
  rows: ArchiveRow[];
  base: ArchiveRow[];
  students: ArchiveStudent[];
  lead: "name" | "no" | null;
  editable: boolean;
  search: string;
  onSearch: (value: string) => void;
  onEdit: (key: string, label: string, value: any) => void;
  onAdd: (values: ArchiveRow, archiveId: string) => boolean;
  onRemove: (key: string) => void;
  onHistory?: (row: ArchiveRow) => void;
  onFocusCell?: (row: ArchiveRow, label: string | null) => void;
  /** 줄 열쇠마다, 칸마다 지금 고치는 다른 사람 */
  editors?: Map<string, Record<string, CellEditor>>;
  flash?: Map<string, string[]>;
};

const PAGE = 200;
const END_WIDTH = 100;
const LEAD = "#lead";
const KIND: Record<TSchoolFormArchiveField["type"], ArchiveColumn["kind"]> = {
  input: "text",
  "input-number": "number",
  select: "select",
  file: "file",
  "file-image": "file",
};

const textOf = (value: any) => (value && typeof value === "object" ? value.originalName : value);

/** 누적 기록의 표. 관리 화면과 본인 화면이 함께 쓴다. */
const ArchiveTable = (props: Props) => {
  const { fields, rows, base, lead, editable, search } = props;
  const [sort, setSort] = useState<{ key: string; order: "asc" | "desc" } | null>(null);
  const [page, setPage] = useState(0);
  const [preview, setPreview] = useState<{ archive?: string; field: string; file: TArchiveFile } | null>(null);
  const draft = useRef<ArchiveRow>({});
  const fileUrl = useArchiveFileUrl(props.label);

  const columns = useMemo<ArchiveColumn[]>(
    () => [
      ...(lead ? [{ key: LEAD, text: lead === "name" ? i18n.t("pages:archive.col.name") : "No", kind: lead }] : []),
      ...fields.map((field) => ({ key: field.label, text: field.label, kind: KIND[field.type] ?? "text" })),
    ],
    [fields, lead]
  );
  const extra = editable ? END_WIDTH : 0;
  const { widths, setWidth, boxRef } = useColumnWidths(columns, `archive.${props.label}`, extra);

  // 차례와 검색은 누르거나 찾을 때 정하고, 글을 고치는 동안에는 그대로 둔다. 쓰는 줄이 자리를 옮기거나 사라지지 않는다.
  const keys = rows.map((row) => row[ROW_KEY]).join("\n");
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const labels = fields.map((field) => field.label);
    const found = rows.filter((row) => matchesArchiveKeyword(row, q, labels));
    if (sort) {
      const key = sort.key === LEAD ? "userName" : sort.key;
      found.sort((a, b) => naturalCompare(textOf(a[key]), textOf(b[key])));
      if (sort.order === "desc") found.reverse();
    }
    return found.map((row) => row[ROW_KEY] as string);
  }, [keys, fields, search, sort]); // eslint-disable-line react-hooks/exhaustive-deps

  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const at = Math.min(page, pages - 1);
  const rowBy = useMemo(() => _.keyBy(rows, ROW_KEY), [rows]);
  const baseBy = useMemo(() => _.keyBy(base, ROW_KEY), [base]);
  const numberOf = useMemo(() => new Map(rows.map((row, i) => [row[ROW_KEY], String(i + 1)])), [keys]); // eslint-disable-line react-hooks/exhaustive-deps

  const act: RowActions = useStableActions({
    edit: (row: ArchiveRow, label: string, value: any) => props.onEdit(row[ROW_KEY], label, value),
    open: (row: ArchiveRow, field: TSchoolFormArchiveField, file: TArchiveFile) => setPreview({ archive: row._id, field: field.label, file }),
    focus: (row: ArchiveRow, label: string | null) => props.onFocusCell?.(row, label),
    remove: (row: ArchiveRow) => {
      if (window.confirm(i18n.t("common:ui.table.deleteConfirm"))) props.onRemove(row[ROW_KEY]);
    },
    history: (row: ArchiveRow) => props.onHistory?.(row),
  });

  const turnSort = (key: string) =>
    setSort((prev) => (prev?.key !== key ? { key, order: "asc" } : prev.order === "asc" ? { key, order: "desc" } : null));

  const total = columns.reduce((sum, one) => sum + widths[one.key], extra);
  const empty = search.trim()
    ? i18n.t("pages:archiveViewer.noResult", { keyword: search.trim() })
    : props.students.length
      ? i18n.t("pages:archiveViewer.emptyTitle")
      : i18n.t("pages:archive.pickStudentFirst");

  return (
    <div className={style.wrap}>
      <div className={style.find}>
        <label>
          <Svg type="search" width="16px" height="16px" />
          <input
            type="search"
            value={search}
            placeholder={i18n.t("pages:archive.search")}
            aria-label={i18n.t("pages:archive.search")}
            onChange={(e) => props.onSearch(e.target.value)}
          />
        </label>
        {pages > 1 && (
          <div className={style.pager}>
            <button type="button" className={style.icon} disabled={at === 0} aria-label={i18n.t("pages:archive.table.prev")} onClick={() => setPage(at - 1)}>
              <Svg type="chevronLeft" width="18px" height="18px" />
            </button>
            {`${at + 1} / ${pages}`}
            <button type="button" className={style.icon} disabled={at === pages - 1} aria-label={i18n.t("pages:archive.table.next")} onClick={() => setPage(at + 1)}>
              <Svg type="chevronRight" width="18px" height="18px" />
            </button>
          </div>
        )}
      </div>
      <div className={style.scroll} ref={boxRef}>
        <table style={{ width: total }}>
          <colgroup>
            {columns.map((one) => (
              <col key={one.key} style={{ width: widths[one.key] }} />
            ))}
            {editable && <col style={{ width: extra }} />}
          </colgroup>
          <thead>
            <tr>
              {columns.map((one) => (
                <ColumnHead
                  key={one.key}
                  text={one.text}
                  className={one.key === LEAD ? style.lead : undefined}
                  width={widths[one.key]}
                  sort={sort?.key === one.key ? sort.order : undefined}
                  onSort={() => turnSort(one.key)}
                  onWidth={(width, keep) => setWidth(one.key, width, keep)}
                  fitWidth={() => fitColumn(one, [...rows, draft.current].map((row) => textOf(row[one.key === LEAD ? "userName" : one.key])))}
                />
              ))}
              {editable && <th aria-label={i18n.t("pages:archive.col.edit")} />}
            </tr>
          </thead>
          <tbody>
            {editable && props.students.length > 0 && (
              <NewRow
                fields={fields}
                students={props.students}
                lead={lead}
                draft={draft}
                onAdd={props.onAdd}
                onOpenFile={(field, file) => setPreview({ field: field.label, file })}
              />
            )}
            {shown.slice(at * PAGE, (at + 1) * PAGE).map((key) => {
              const row = rowBy[key];
              if (!row) return null;
              return (
                <ArchiveTableRow
                  key={key}
                  row={row}
                  base={baseBy[key]}
                  fields={fields}
                  lead={lead === "name" ? row.userName ?? "" : lead === "no" ? numberOf.get(key) : undefined}
                  leadTitle={lead === "name" ? [row.grade, row.userId].filter(Boolean).join(" · ") : undefined}
                  editable={editable}
                  withHistory={!!props.onHistory}
                  editors={props.editors?.get(key)}
                  flash={props.flash?.get(key)}
                  act={act}
                />
              );
            })}
            {!shown.length && (
              <tr>
                <td className={style.empty} colSpan={columns.length + (editable ? 1 : 0)}>
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {preview && (
        <FilePreviewModal
          file={preview.file}
          onClose={() => setPreview(null)}
          signUrl={(view) => fileUrl(preview.file, preview.archive, preview.field, view)}
        />
      )}
    </div>
  );
};

export default ArchiveTable;
