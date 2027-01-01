import React from "react";
import style from "../../editor.module.scss";
import useEditorStore from "../../store/useEditorStore";
import BlockPanel from "./panels/BlockPanel";
import TableCellPanel from "./panels/TableCellPanel";
import ParagraphPanel from "./panels/ParagraphPanel";
import InputPanel from "./panels/InputPanel";
import ImagePanel from "./panels/ImagePanel";
import ChartPanel from "./panels/ChartPanel";
import LinePanel from "./panels/LinePanel";
import IssuePanel from "./panels/IssuePanel";

const Sidebar = () => {
  const selectedBlock = useEditorStore((s) => {
    if (!s.selectedBlockId) return null;
    return s.blocks.find((b) => b.id === s.selectedBlockId) ?? null;
  });

  const formType = useEditorStore((s) => s.formType);

  const blockType = selectedBlock?.type;

  return (
    <div className={style.sidebar_container}>
      <div className={style.sidebar}>
        <BlockPanel />
        {formType === "print" && <IssuePanel />}
        {blockType === "table" && <TableCellPanel />}
        {blockType === "paragraph" && <ParagraphPanel />}
        {(blockType === "divider" || blockType === "frame") && <LinePanel />}
        {blockType === "input" && <InputPanel />}
        {blockType === "image" && <ImagePanel />}
        {blockType === "chart" && <ChartPanel />}
      </div>
    </div>
  );
};

export default Sidebar;
