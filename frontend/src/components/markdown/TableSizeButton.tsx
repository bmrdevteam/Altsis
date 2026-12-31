import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import RibbonButton from "components/editorRibbon/RibbonButton";
import { useKeepInView } from "./hooks/useKeepInView";
import { insertEditorTable } from "./insertEditorTable";
import style from "./markdown.module.scss";

type Props = {
  editor: Editor;
  open: boolean;
  onOpen: (open: boolean) => void;
};

const SIZE_GRID_START = 5;
const SIZE_GRID_MAX = 20;

/** 줄과 칸 수를 골라 표를 넣는다 */
const TableSizeButton = ({ editor, open, onOpen }: Props) => {
  const [sizeHover, setSizeHover] = useState({ rows: 0, cols: 0 });
  const [sizeGrid, setSizeGrid] = useState({ rows: SIZE_GRID_START, cols: SIZE_GRID_START });
  const sizeMenuRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  useKeepInView(popoverRef, open && sizeGrid.cols);

  useEffect(() => {
    if (!open) return;
    setSizeHover({ rows: 0, cols: 0 });
    setSizeGrid({ rows: SIZE_GRID_START, cols: SIZE_GRID_START });
  }, [open]);

  const growSizeGrid = (row: number, col: number) => {
    setSizeHover({ rows: row, cols: col });
    setSizeGrid((grid) => ({
      rows:
        row === grid.rows && grid.rows < SIZE_GRID_MAX
          ? grid.rows + 1
          : grid.rows,
      cols:
        col === grid.cols && grid.cols < SIZE_GRID_MAX
          ? grid.cols + 1
          : grid.cols,
    }));
  };

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (sizeMenuRef.current?.contains(event.target as Node)) return;
      onOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onOpen]);

  return (
    <div className={style.colorBtnWrapper} ref={sizeMenuRef}>
      <RibbonButton icon="table" label={i18n.t("editor:c.table")} expanded={open} onClick={() => onOpen(!open)} />
      {open && (
        <div
          ref={popoverRef}
          className={style.tableSizePopover}
          data-editor-popup
          onMouseDown={(event) => event.preventDefault()}
        >
          <div
            className={style.tableSizeGrid}
            style={{
              gridTemplateColumns: `repeat(${sizeGrid.cols}, 14px)`,
            }}
          >
            {Array.from(
              { length: sizeGrid.rows * sizeGrid.cols },
              (_, index) => {
              const row = Math.floor(index / sizeGrid.cols) + 1;
              const col = (index % sizeGrid.cols) + 1;
              const active = row <= sizeHover.rows && col <= sizeHover.cols;
              return (
                <button
                  key={`${row}-${col}`}
                  type="button"
                  aria-label={i18n.t("editor:table.cellAria", { row, col })}
                  className={
                    active ? style.tableSizeCellOn : style.tableSizeCell
                  }
                  onMouseEnter={() => growSizeGrid(row, col)}
                  onClick={() => {
                    insertEditorTable(editor, row, col);
                    onOpen(false);
                  }}
                />
              );
            })}
          </div>
          <div className={style.tableSizeLabel}>
            {sizeHover.rows > 0
              ? `${sizeHover.rows} × ${sizeHover.cols}`
              : i18n.t("editor:table.pickSize")}
          </div>
        </div>
      )}
    </div>
  );
};

export default TableSizeButton;
