import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import { Editor } from "@tiptap/react";
import { useEditorChromeTick } from "./hooks/useEditorChromeTick";
import Svg from "assets/svg/Svg";
import ColorDropdown from "./ColorDropdown";
import TableBorderDropdown from "./TableBorderDropdown";
import {
  canMergeAdjacentCells,
  mergeAdjacentCells,
} from "./tableCellSelection";
import UndoRedoButtons from "./UndoRedoButtons";
import { insertEditorTable } from "./insertEditorTable";
import style from "./markdown.module.scss";

type Props = {
  editor: Editor;
  sizeMenuOpen: boolean;
  onSizeMenuOpenChange: (open: boolean) => void;
};

const SIZE_GRID_START = 5;
const SIZE_GRID_MAX = 20;

type TableToolButton =
  | { divider: true }
  | {
      icon: string;
      title: string;
      action: () => void;
      disabled?: () => boolean;
      isActive?: () => boolean;
    };

const getCellAttrs = (editor: Editor) => {
  if (editor.isActive("tableHeader")) {
    return editor.getAttributes("tableHeader");
  }
  return editor.getAttributes("tableCell");
};

const TableToolbar = ({
  editor,
  sizeMenuOpen,
  onSizeMenuOpenChange,
}: Props) => {
  useEditorChromeTick(editor);
  const [showCellColor, setShowCellColor] = useState(false);
  const [showBorder, setShowBorder] = useState(false);
  const [sizeHover, setSizeHover] = useState({ rows: 0, cols: 0 });
  const [sizeGrid, setSizeGrid] = useState({
    rows: SIZE_GRID_START,
    cols: SIZE_GRID_START,
  });
  const sizeMenuRef = useRef<HTMLDivElement>(null);
  const cellAttrs = getCellAttrs(editor);
  const vAlign = cellAttrs.verticalAlign || null;

  const setCellAttr = (name: string, value: string | null) => {
    editor.chain().focus().setCellAttribute(name, value).run();
  };

  const editButtons: TableToolButton[] = [
    {
      icon: "tableInsertUp",
      title: i18n.t("editor:table.rowAbove"),
      action: () => editor.chain().focus().addRowBefore().run(),
      disabled: () => !editor.can().addRowBefore(),
    },
    {
      icon: "tableInsertDown",
      title: i18n.t("editor:table.rowBelow"),
      action: () => editor.chain().focus().addRowAfter().run(),
      disabled: () => !editor.can().addRowAfter(),
    },
    {
      icon: "tableInsertLeft",
      title: i18n.t("editor:table.colLeft"),
      action: () => editor.chain().focus().addColumnBefore().run(),
      disabled: () => !editor.can().addColumnBefore(),
    },
    {
      icon: "tableInsertRight",
      title: i18n.t("editor:table.colRight"),
      action: () => editor.chain().focus().addColumnAfter().run(),
      disabled: () => !editor.can().addColumnAfter(),
    },
    { divider: true },
    {
      icon: "tableMergeHorizontal",
      title: i18n.t("editor:table.mergeRight"),
      action: () => {
        if (editor.can().mergeCells()) {
          editor.chain().focus().mergeCells().run();
          return;
        }
        mergeAdjacentCells(editor, "right");
      },
      disabled: () =>
        !editor.can().mergeCells() && !canMergeAdjacentCells(editor, "right"),
    },
    {
      icon: "tableMergeVertical",
      title: i18n.t("editor:table.mergeDown"),
      action: () => mergeAdjacentCells(editor, "down"),
      disabled: () => !canMergeAdjacentCells(editor, "down"),
    },
    {
      icon: "tableSplit",
      title: i18n.t("editor:table.split"),
      action: () => editor.chain().focus().splitCell().run(),
      disabled: () => !editor.can().splitCell(),
    },
    { divider: true },
    {
      icon: "tableHeaderRow",
      title: i18n.t("editor:table.headerRow"),
      action: () => editor.chain().focus().toggleHeaderRow().run(),
      disabled: () => !editor.can().toggleHeaderRow(),
    },
    { divider: true },
    {
      icon: "alignTop",
      title: i18n.t("editor:table.alignTop"),
      action: () =>
        editor.chain().focus().setCellAttribute("verticalAlign", "top").run(),
      isActive: () => vAlign === "top",
    },
    {
      icon: "alignMiddle",
      title: i18n.t("editor:table.alignMiddle"),
      action: () =>
        editor.chain().focus().setCellAttribute("verticalAlign", "middle").run(),
      isActive: () => vAlign === "middle",
    },
    {
      icon: "alignBottom",
      title: i18n.t("editor:table.alignBottom"),
      action: () =>
        editor.chain().focus().setCellAttribute("verticalAlign", "bottom").run(),
      isActive: () => vAlign === "bottom",
    },
    { divider: true },
    {
      icon: "tableDeleteRow",
      title: i18n.t("editor:table.deleteRow"),
      action: () => editor.chain().focus().deleteRow().run(),
      disabled: () => !editor.can().deleteRow(),
    },
    {
      icon: "tableDeleteColumn",
      title: i18n.t("editor:table.deleteCol"),
      action: () => editor.chain().focus().deleteColumn().run(),
      disabled: () => !editor.can().deleteColumn(),
    },
    {
      icon: "delete",
      title: i18n.t("editor:table.deleteTable"),
      action: () => editor.chain().focus().deleteTable().run(),
      disabled: () => !editor.can().deleteTable(),
    },
  ];

  useEffect(() => {
    if (!sizeMenuOpen) return;
    setSizeHover({ rows: 0, cols: 0 });
    setSizeGrid({ rows: SIZE_GRID_START, cols: SIZE_GRID_START });
  }, [sizeMenuOpen]);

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
    if (!sizeMenuOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (sizeMenuRef.current?.contains(event.target as Node)) return;
      onSizeMenuOpenChange(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onSizeMenuOpenChange(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [sizeMenuOpen, onSizeMenuOpenChange]);

  const inTable = editor.isActive("table");
  const buttons: TableToolButton[] = inTable
    ? [{ divider: true }, ...editButtons]
    : [];

  return (
    <div
      className={style.toolbarButtons}
      role="toolbar"
      aria-label={i18n.t("editor:table.tools")}
      onMouseDown={(e) => e.preventDefault()}
    >
      <UndoRedoButtons editor={editor} />
      <span className={style.tableBubbleDivider} />
      <div className={style.colorBtnWrapper} ref={sizeMenuRef}>
        <button
          type="button"
          title={i18n.t("editor:table.insert")}
          aria-label={i18n.t("editor:table.insert")}
          aria-expanded={sizeMenuOpen}
          onClick={() => onSizeMenuOpenChange(!sizeMenuOpen)}
          className={style.toolbarBtn}
        >
          <Svg type="table" width="18px" height="18px" />
        </button>
        {sizeMenuOpen && (
          <div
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
                      onSizeMenuOpenChange(false);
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
      {buttons.map((btn, idx) =>
        "divider" in btn ? (
          <span key={idx} className={style.tableBubbleDivider} />
        ) : (
          <button
            key={idx}
            type="button"
            title={btn.title}
            aria-label={btn.title}
            onClick={btn.action}
            disabled={btn.disabled?.()}
            className={`${style.toolbarBtn} ${
              btn.isActive?.() ? style.toolbarBtnActive : ""
            }`}
          >
            <Svg type={btn.icon} width="18px" height="18px" />
          </button>
        )
      )}
      {inTable && (
        <>
          <div className={style.colorBtnWrapper}>
            <button
              type="button"
              title={i18n.t("editor:table.border")}
              onClick={() => {
                setShowBorder(!showBorder);
                setShowCellColor(false);
              }}
              className={`${style.toolbarBtn} ${
                showBorder ||
                cellAttrs.borderColor ||
                cellAttrs.borderStyle ||
                cellAttrs.borderWidth
                  ? style.toolbarBtnActive
                  : ""
              }`}
            >
              <Svg type="border" width="18px" height="18px" />
              <span
                className={style.colorIndicator}
                style={{
                  backgroundColor: cellAttrs.borderColor || "currentColor",
                }}
              />
            </button>
            {showBorder && (
              <TableBorderDropdown
                borderColor={cellAttrs.borderColor}
                borderStyle={cellAttrs.borderStyle}
                borderWidth={cellAttrs.borderWidth}
                onChangeColor={(color) => setCellAttr("borderColor", color)}
                onChangeStyle={(borderStyle) =>
                  setCellAttr("borderStyle", borderStyle)
                }
                onChangeWidth={(borderWidth) =>
                  setCellAttr("borderWidth", borderWidth)
                }
                onReset={() => {
                  editor
                    .chain()
                    .focus()
                    .setCellAttribute("borderColor", null)
                    .setCellAttribute("borderStyle", null)
                    .setCellAttribute("borderWidth", null)
                    .run();
                }}
                onClose={() => setShowBorder(false)}
              />
            )}
          </div>
          <div className={style.colorBtnWrapper}>
            <button
              type="button"
              title={i18n.t("editor:table.bg")}
              onClick={() => {
                setShowCellColor(!showCellColor);
                setShowBorder(false);
              }}
              className={style.toolbarBtn}
            >
              <Svg type="highlightColor" width="18px" height="18px" />
            </button>
            {showCellColor && (
              <ColorDropdown
                currentColor={cellAttrs.backgroundColor}
                onSelect={(color) => setCellAttr("backgroundColor", color)}
                onClose={() => setShowCellColor(false)}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default TableToolbar;
