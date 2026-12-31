import React, { useCallback } from "react";
import style from "../../editor.module.scss";
import useEditorStore from "../../store/useEditorStore";
import { TableBlockData } from "../../types";
import { cellEditorHtml } from "../../functions/cellText";
import RichTextField from "../../richText/RichTextField";

type Props = {
  blockId: string;
  blockIndex: number;
  column: number;
  row: number;
};

const ParagraphCell = (props: Props) => {
  const cell = useEditorStore(
    (s) =>
      (s.blocks[props.blockIndex]?.data as TableBlockData)?.table?.[props.row]?.[
        props.column
      ]
  );
  const mode = useEditorStore((s) => s.mode);
  const externalRevision = useEditorStore((s) => s.externalRevision);

  const handleChange = useCallback(
    (html: string) => {
      useEditorStore.setState((state) => {
        const tableData = state.blocks[props.blockIndex]?.data as TableBlockData;
        const c = tableData?.table?.[props.row]?.[props.column];
        if (c) {
          if (!c.data) c.data = {};
          c.data.text = html;
        }
      });
      useEditorStore.getState().markDirty();
    },
    [props.blockIndex, props.row, props.column]
  );

  const handleBlur = useCallback(() => {
    useEditorStore.getState().saveSnapshot();
  }, []);

  return (
    <RichTextField
      html={cellEditorHtml(cell?.data?.text)}
      editable={mode === "edit"}
      externalRevision={externalRevision}
      onChange={handleChange}
      onBlur={handleBlur}
      className={style.cell}
      wrapperStyle={{ textAlign: cell?.align }}
    />
  );
};

export default React.memo(ParagraphCell);
