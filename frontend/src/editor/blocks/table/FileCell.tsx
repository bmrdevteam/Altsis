import i18n from "i18n";
import React from "react";
import style from "../../editor.module.scss";
import useEditorStore from "../../store/useEditorStore";
import { TableBlockData } from "../../types";
import { resolveFileCellMax } from "../../functions/fileCell";

type Props = {
  blockId: string;
  blockIndex: number;
  column: number;
  row: number;
};

/**
 * 양식 편집 화면의 파일셀 미리보기.
 * 실제 업로드는 작성 화면(ParsedTableBlock → ParsedFileCell)에서 한다.
 */
const FileCell = (props: Props) => {
  const cell = useEditorStore(
    (s) =>
      (s.blocks[props.blockIndex]?.data as TableBlockData)?.table?.[
        props.row
      ]?.[props.column],
  );
  const isImage = cell?.fileAccept === "image";
  const max = resolveFileCellMax(cell?.maxFiles);

  return (
    <div
      className={style.cell}
      style={{
        textAlign: cell?.align,
        color: "var(--accent-4)",
        fontSize: cell?.fontSize,
      }}
    >
      {i18n.t(isImage ? "editor:fileCell.imageMax" : "editor:fileCell.fileMax", { max })}
    </div>
  );
};

export default React.memo(FileCell);
