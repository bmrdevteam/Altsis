import Loading from "components/loading/Loading";
import ArchiveTable from "../table/ArchiveTable";
import { ARCHIVE_NAME_COLUMN_KEY } from "../useArchiveListFilter";
import useArchivePage, { ArchiveViewProps } from "../useArchivePage";

/** 관리 화면의 누적 기록: 고른 학생들의 줄을 한 표에서 고친다. */
const ArrayView = (props: ArchiveViewProps) => {
  const { records, shownFields, canEdit, editors, focusCell, showHistory, top, overlays } = useArchivePage(props, "array");
  const showName = !props.visibleKeys || props.visibleKeys.has(ARCHIVE_NAME_COLUMN_KEY);

  return (
    <>
      {top}
      {records.isLoading ? (
        <Loading height={"calc(100vh - 55px)"} />
      ) : (
        <ArchiveTable
          label={props.pid}
          fields={shownFields}
          rows={records.rows}
          base={records.base}
          students={records.students}
          lead={showName ? "name" : null}
          editable={canEdit}
          search={props.keyword ?? ""}
          onSearch={(value) => props.onSearchChange?.(value)}
          onEdit={records.edit}
          onAdd={records.add}
          onRemove={records.remove}
          onHistory={showHistory}
          onFocusCell={focusCell}
          editors={editors}
          flash={records.flash}
        />
      )}
      {overlays}
    </>
  );
};

export default ArrayView;
