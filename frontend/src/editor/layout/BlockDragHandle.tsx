import i18n from "i18n";
import React from "react";
import Svg from "../../assets/svg/Svg";
import style from "../editor.module.scss";
import useEditorStore from "../store/useEditorStore";
import { BLOCK_DRAG_TYPE } from "../functions/blockDrag";

type Props = { blockId: string; className?: string };

/**
 * Grip that drags a block to a new place. Blocks are the drop targets (see
 * Block.tsx). Keyboard users move blocks with ⌘/Ctrl+Shift+↑/↓ instead.
 */
const BlockDragHandle = ({ blockId, className }: Props) => {
  const handleDragStart = (e: React.DragEvent) => {
    e.stopPropagation();
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData(BLOCK_DRAG_TYPE, blockId);
    const blockEl = document.getElementById(blockId);
    if (blockEl) e.dataTransfer.setDragImage(blockEl, 16, 16);
    useEditorStore.getState().startBlockDrag(blockId);
  };

  return (
    <div
      className={`${style.drag_handle} ${className ?? ""}`}
      draggable
      onDragStart={handleDragStart}
      onDragEnd={() => useEditorStore.getState().endBlockDrag()}
      onClick={(e) => {
        e.stopPropagation();
        useEditorStore.getState().selectBlock(blockId);
      }}
      title={i18n.t("editor:block.drag")}
      aria-hidden="true"
    >
      <Svg type="dragIndicator" width="16px" height="16px" />
    </div>
  );
};

export default BlockDragHandle;
