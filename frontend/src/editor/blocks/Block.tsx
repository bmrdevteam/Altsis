import React from "react";
import useEditorStore from "../store/useEditorStore";
import style from "../editor.module.scss";
import ParagraphBlock from "./ParagraphBlock";
import TableBlock from "./table/TableBlock";
import InputBlock from "./InputBlock";
import DataTableBlock from "./dataTable/DataTableBlock";
import TimeTableBlock from "./timeTable/TimeTableBlock";
import DividerBlock from "./DividerBlock";
import ImageBlock from "./ImageBlock";
import ChartBlock from "./ChartBlock";
import BlockAddMenu from "../layout/BlockAddMenu";
import BlockDragHandle from "../layout/BlockDragHandle";
import { BLOCK_DRAG_TYPE, dropPositionFor } from "../functions/blockDrag";

type Props = { blockId: string; index: number };

const Block = (props: Props) => {
  const block = useEditorStore((s) => s.blocks[props.index]);
  const selectBlock = useEditorStore((s) => s.selectBlock);
  const selectedBlockId = useEditorStore((s) => s.selectedBlockId);
  const mode = useEditorStore((s) => s.mode);
  const isDragging = useEditorStore(
    (s) => s.draggingBlockId !== null && s.draggingBlockId === block?.id
  );
  const dropPosition = useEditorStore((s) =>
    s.dropTarget && s.dropTarget.blockId === block?.id
      ? s.dropTarget.position
      : null
  );

  if (!block) return null;

  const isSelected = selectedBlockId === block.id;

  const blockContent = () => {
    switch (block.type) {
      case "paragraph":
        return <ParagraphBlock blockId={block.id} index={props.index} />;
      case "table":
        return <TableBlock blockId={block.id} index={props.index} />;
      case "divider":
        return <DividerBlock blockId={block.id} index={props.index} />;
      case "timetable":
        return <TimeTableBlock index={props.index} />;
      case "input":
        return <InputBlock blockId={block.id} index={props.index} />;
      case "chart":
        return <ChartBlock blockId={block.id} index={props.index} />;
      case "image":
        return <ImageBlock blockId={block.id} index={props.index} />;
      default:
        return <ParagraphBlock blockId={block.id} index={props.index} />;
    }
  };

  const wrapperWidth = (block.data as any)?.width ?? 100;
  const sideBySide = Number(wrapperWidth) < 100;

  const isBlockDrag = (e: React.DragEvent) =>
    e.dataTransfer.types.includes(BLOCK_DRAG_TYPE);

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!isBlockDrag(e)) return;
    e.preventDefault(); // allow the drop (and no text insertion)
    e.dataTransfer.dropEffect = "move";
    const store = useEditorStore.getState();
    if (store.draggingBlockId === block.id) {
      store.setDropTarget(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    store.setDropTarget({
      blockId: block.id,
      position: dropPositionFor(rect, e.clientX, e.clientY, sideBySide),
    });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (!isBlockDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    useEditorStore.getState().dropDraggedBlock();
  };

  const dropClass =
    dropPosition === null
      ? ""
      : `${style.drop_indicator} ${style[`drop_${dropPosition}`]} ${
          sideBySide ? style.drop_side : ""
        }`;

  // For image blocks, calculate margin based on alignment
  const getWrapperMargin = () => {
    if (block.type !== "image") return undefined;
    const alignment = (block.data as any)?.alignment || "center";
    if (alignment === "left") return "0 auto 0 0";
    if (alignment === "right") return "0 0 0 auto";
    return "0 auto"; // center
  };

  return (
    <div
      id={block.id}
      className={`${style.block_wrapper} ${isSelected ? style.selected : ""} ${
        isDragging ? style.dragging : ""
      } ${dropClass}`}
      onClick={(e) => {
        e.stopPropagation();
        selectBlock(block.id);
      }}
      style={{ width: `${wrapperWidth}%`, margin: getWrapperMargin() }}
      onDragOver={mode === "edit" ? handleDragOver : undefined}
      onDrop={mode === "edit" ? handleDrop : undefined}
    >
      {mode === "edit" && !isSelected && (
        <div
          className={`${style.block_gutter} ${
            sideBySide ? style.gutter_inside : ""
          }`}
        >
          <BlockAddMenu insertIndex={props.index + 1} variant="icon" />
          <BlockDragHandle blockId={block.id} />
        </div>
      )}
      {blockContent()}
    </div>
  );
};

export default React.memo(Block);
