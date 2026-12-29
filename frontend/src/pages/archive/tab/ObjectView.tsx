import { useMemo } from "react";
import Loading from "components/loading/Loading";
import style from "style/pages/archive.module.scss";
import ArchiveObjectField from "../ArchiveObjectField";
import { ARCHIVE_NAME_COLUMN_KEY, matchesArchiveKeyword } from "../useArchiveListFilter";
import useArchivePage, { ArchiveViewProps } from "../useArchivePage";
import { ROW_KEY } from "../useArchiveRecords";
import useStableActions from "../useStableActions";

/** 관리 화면의 단일 기록: 학생마다 한 묶음을 고친다. */
const ObjectView = (props: ArchiveViewProps) => {
  const { records, shownFields, canEdit, editors, focusCell, top, overlays } = useArchivePage(props, "object");
  const act = useStableActions({ edit: records.edit, putFile: records.editNow, focus: focusCell });
  const showName = !props.visibleKeys || props.visibleKeys.has(ARCHIVE_NAME_COLUMN_KEY);

  // 글을 고치는 동안에는 찾은 결과를 다시 정하지 않는다. 쓰던 학생이 사라지지 않는다.
  const { keyword = "", fieldLabels } = props;
  const found = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return new Set(records.rows.filter((row) => matchesArchiveKeyword(row, q, fieldLabels ?? [])).map((row) => row[ROW_KEY]));
  }, [records.base, keyword, fieldLabels]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {top}
      {records.isLoading ? (
        <Loading height={"calc(100vh - 55px)"} />
      ) : (
        <div className={style.content} style={{ paddingBottom: "24px" }}>
          {records.rows.map((row, index) => {
            const key = row[ROW_KEY];
            if (!found.has(key)) return null;
            return (
              <div key={key} className={style.studentCard} style={{ marginTop: "24px" }}>
                {showName && (
                  <div className={style.studentName} style={{ marginBottom: "12px" }}>
                    <h3>{`${index + 1}. ${row.userName} (${row.grade}/${row.userId})`}</h3>
                  </div>
                )}
                {shownFields.map((field) => (
                  <ArchiveObjectField
                    key={field.label}
                    label={props.pid}
                    field={field}
                    row={row}
                    editable={canEdit}
                    editor={editors.get(key)?.[field.label]}
                    lit={records.flash.get(key)?.includes(field.label)}
                    act={act}
                  />
                ))}
              </div>
            );
          })}
        </div>
      )}
      {overlays}
    </>
  );
};

export default ObjectView;
