import i18n from "i18n";
import { MutableRefObject, useState } from "react";
import { TSchoolFormArchiveField } from "types/schools";
import { overLimitsOf } from "../archiveLimits";
import { ArchiveRow, ArchiveStudent } from "../useArchiveRecords";
import { TArchiveFile } from "../useArchiveUpload";
import ArchiveCell from "./ArchiveCell";
import style from "./archiveTable.module.scss";

type Props = {
  fields: TSchoolFormArchiveField[];
  /** 줄을 더할 학생들. 본인 기록이면 한 사람뿐이다 */
  students: ArchiveStudent[];
  lead: "name" | "no" | null;
  /** 더했으면 true. archiveId가 비면 모두에게 더한다 */
  onAdd: (values: ArchiveRow, archiveId: string) => boolean;
  onOpenFile: (field: TSchoolFormArchiveField, file: TArchiveFile) => void;
  /** 지금 적고 있는 값. 표가 열 너비를 내용에 맞출 때 함께 잰다 */
  draft: MutableRefObject<ArchiveRow>;
};

/** 표 맨 위의 새 줄. 학생을 고르지 않으면 고른 학생 모두에게 더하고, 몇 명인지 단추에 적는다. */
const NewRow = ({ fields, students, lead, onAdd, onOpenFile, draft }: Props) => {
  const [values, setValues] = useState<ArchiveRow>({});
  draft.current = values;
  const [to, setTo] = useState("");
  const [uploads, setUploads] = useState(0);
  const target = students.some((one) => one._id === to) ? to : "";
  const count = target ? 1 : students.length;
  const blank = !fields.some(({ label }) => values[label]?.key || String(values[label] ?? "").trim());

  const add = () => {
    if (!blank && onAdd(values, target)) setValues({});
  };

  return (
    <tr className={style.new} data-alter-add-row>
      {lead === "name" && (
        <td className={style.lead}>
          <div className={style.cell}>
            <select value={target} aria-label={i18n.t("pages:archive.col.name")} onChange={(e) => setTo(e.target.value)}>
              <option value="">{i18n.t("pages:archive.table.everyone")}</option>
              {students.map((one) => (
                <option key={one._id} value={one._id}>
                  {one.userName}
                </option>
              ))}
            </select>
          </div>
        </td>
      )}
      {lead === "no" && <td className={style.lead} />}
      {fields.map((field) => (
        <td key={field.label}>
          <ArchiveCell
            field={field}
            value={values[field.label]}
            name={i18n.t("pages:archive.table.newOf", { name: field.label })}
            editable
            onChange={(value) => setValues((prev) => ({ ...prev, [field.label]: value }))}
            onOpenFile={(file) => onOpenFile(field, file)}
            onBusy={(busy) => setUploads((prev) => prev + (busy ? 1 : -1))}
          />
        </td>
      ))}
      <td className={style.end}>
        <button type="button" className={style.add} disabled={blank || uploads > 0 || overLimitsOf(values, fields).length > 0} onClick={add}>
          {count > 1 ? i18n.t("pages:archive.table.addMany", { n: count }) : i18n.t("pages:archive.table.add")}
        </button>
      </td>
    </tr>
  );
};

export default NewRow;
