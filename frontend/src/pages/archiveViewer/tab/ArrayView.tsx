import { useState } from "react";
import ArchiveTable from "pages/archive/table/ArchiveTable";
import Loading from "components/loading/Loading";
import useMyArchive, { MyArchiveProps } from "../useMyArchive";

/** 본인 기록과 자녀 기록의 누적 항목 */
const ArrayView = (props: MyArchiveProps) => {
  const { label, fields, records, editable, top } = useMyArchive(props, "array");
  const [keyword, setKeyword] = useState("");

  return (
    <>
      {top}
      {records.isLoading ? (
        <Loading height={"calc(100vh - 55px)"} />
      ) : (
        <ArchiveTable
          label={label}
          fields={fields}
          rows={records.rows}
          base={records.base}
          students={records.students}
          lead="no"
          editable={editable}
          search={keyword}
          onSearch={setKeyword}
          onEdit={records.edit}
          onAdd={records.add}
          onRemove={records.remove}
        />
      )}
      {records.popups}
    </>
  );
};

export default ArrayView;
