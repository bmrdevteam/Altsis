import i18n from "i18n";
import { memo } from "react";
import Svg from "assets/svg/Svg";
import { TSchoolFormArchiveField } from "types/schools";
import { sameCell } from "../archiveChanges";
import { ArchiveRow } from "../useArchiveRecords";
import { TArchiveFile } from "../useArchiveUpload";
import ArchiveCell from "./ArchiveCell";
import EditorTag, { CellEditor, toneClass } from "./EditorTag";
import style from "./archiveTable.module.scss";

/** 줄에서 하는 일. 늘 같은 객체를 넘겨야 고치지 않은 줄을 다시 그리지 않는다. */
export type RowActions = {
  edit: (row: ArchiveRow, label: string, value: any) => void;
  open: (row: ArchiveRow, field: TSchoolFormArchiveField, file: TArchiveFile) => void;
  focus: (row: ArchiveRow, label: string | null) => void;
  remove: (row: ArchiveRow) => void;
  history: (row: ArchiveRow) => void;
};

type Props = {
  row: ArchiveRow;
  /** 저장된 값. 다르면 아직 저장하지 않은 칸이다 */
  base?: ArchiveRow;
  fields: TSchoolFormArchiveField[];
  /** 맨 앞 칸에 적는 글: 학생 이름이나 차례. 없으면 칸도 없다 */
  lead?: string;
  leadTitle?: string;
  editable: boolean;
  withHistory: boolean;
  /** 칸마다 지금 고치는 다른 사람 */
  editors?: Record<string, CellEditor>;
  /** 다른 사람이 방금 바꾼 칸 */
  flash?: string[];
  act: RowActions;
};

const ArchiveTableRow = ({ row, base, fields, lead, leadTitle, editable, withHistory, editors, flash, act }: Props) => (
  <tr>
    {lead !== undefined && (
      <td className={style.lead} title={leadTitle}>
        {lead}
      </td>
    )}
    {fields.map((field) => {
      const { label } = field;
      const editor = editors?.[label];
      const marks = [
        editable && !sameCell(base?.[label], row[label]) && style.dirty,
        editor && `${style.edited} ${toneClass(editor.tone)}`,
        flash?.includes(label) && style.flash,
      ];
      return (
        <td
          key={label}
          className={marks.filter(Boolean).join(" ") || undefined}
          onFocus={editable ? () => act.focus(row, label) : undefined}
          onBlur={editable ? () => act.focus(row, null) : undefined}
        >
          <ArchiveCell
            field={field}
            value={row[label]}
            name={`${row.userName ?? ""} ${label}`.trim()}
            editable={editable}
            onChange={(value) => act.edit(row, label, value)}
            onOpenFile={(file) => act.open(row, field, file)}
          />
          {editor && <EditorTag editor={editor} />}
        </td>
      );
    })}
    {editable && (
      <td className={style.end}>
        {withHistory && (
          <button type="button" className={style.icon} aria-label={i18n.t("pages:archive.history.title")} title={i18n.t("pages:archive.history.title")} onClick={() => act.history(row)}>
            <Svg type="time" width="18px" height="18px" />
          </button>
        )}
        <button type="button" className={style.icon} aria-label={i18n.t("pages:archive.delete")} title={i18n.t("pages:archive.delete")} onClick={() => act.remove(row)}>
          <Svg type="trash" width="18px" height="18px" />
        </button>
      </td>
    )}
  </tr>
);

export default memo(ArchiveTableRow);
