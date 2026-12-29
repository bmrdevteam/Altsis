import i18n from "i18n";
import { useState } from "react";
import { Editor } from "@tiptap/react";
import { useEditorChromeTick } from "./hooks/useEditorChromeTick";
import Svg from "assets/svg/Svg";
import ColorDropdown from "./ColorDropdown";
import TableBorderDropdown from "./TableBorderDropdown";
import {
  canMergeAdjacentCells,
  mergeAdjacentCells,
} from "./tableCellSelection";
import style from "./markdown.module.scss";

type Props = { editor: Editor };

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

/** 도구 줄의 「표」: 커서가 표 안에 있을 때 */
const TableToolbar = ({ editor }: Props) => {
  useEditorChromeTick(editor);
  const [showCellColor, setShowCellColor] = useState(false);
  const [showBorder, setShowBorder] = useState(false);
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

  return (
    <div
      className={style.toolbarButtons}
    >
      {editButtons.map((btn, idx) =>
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
    </div>
  );
};

export default TableToolbar;
