import ArchiveObjectField from "pages/archive/ArchiveObjectField";
import { ROW_KEY } from "pages/archive/useArchiveRecords";
import useStableActions from "pages/archive/useStableActions";
import Loading from "components/loading/Loading";
import style from "style/pages/archive.module.scss";
import useMyArchive, { MyArchiveProps } from "../useMyArchive";

/** 본인 기록과 자녀 기록의 단일 항목 */
const ObjectView = (props: MyArchiveProps) => {
  const { label, fields, records, editable, top } = useMyArchive(props, "object");
  const act = useStableActions({ edit: records.edit, putFile: records.editNow, focus: () => undefined });

  return (
    <>
      {top}
      {records.isLoading ? (
        <Loading height={"calc(100vh - 55px)"} />
      ) : (
        <div className={style.content} style={{ paddingBottom: "24px" }}>
          {records.rows.map((row) => (
            <div key={row[ROW_KEY]}>
              {fields.map((field) => (
                <ArchiveObjectField key={field.label} label={label} field={field} row={row} editable={editable} act={act} />
              ))}
            </div>
          ))}
        </div>
      )}
      {records.popups}
    </>
  );
};

export default ObjectView;
