import i18n from "i18n";
import type { EditorKey } from "components/markdown/editorKey";
import React, { useEffect, useRef, useState } from "react";
import Svg from "../../assets/svg/Svg";
import style from "../editor.module.scss";
import useEditorStore from "../store/useEditorStore";
import { BlockType } from "../types";

/** Blocks a user can add, in menu order. Shared with the sidebar panel. */
export const ADDABLE_BLOCKS: {
  type: BlockType;
  label: EditorKey;
  icon: string;
}[] = [
  { type: "paragraph", label: "editor:block.text", icon: "text" },
  { type: "table", label: "editor:c.table", icon: "table" },
  { type: "divider", label: "editor:c.divider", icon: "minus" },
  { type: "frame", label: "editor:frame.name", icon: "file" },
  { type: "image", label: "editor:c.image", icon: "image" },
  { type: "chart", label: "editor:block.chart", icon: "analyze" },
];

/** Add a block at `index` and, for text, put the caret in it. */
export function insertBlockAt(type: BlockType, index: number) {
  const store = useEditorStore.getState();
  store.addBlock({ blockType: type, insertAfterIndex: index });
  if (type !== "paragraph") return;
  const newId = useEditorStore.getState().selectedBlockId;
  window.setTimeout(() => {
    const editable = newId
      ? (document
          .getElementById(newId)
          ?.querySelector('[contenteditable="true"]') as HTMLElement | null)
      : null;
    editable?.focus();
  }, 0);
}

type Props = {
  /** Position the new block takes in the block list */
  insertIndex: number;
  /** "icon": small + button; "button": labelled button for an empty form */
  variant: "icon" | "button";
  /** Extra class for the trigger (e.g. gutter / toolbar placement) */
  className?: string;
};

/**
 * "+" button that opens a small menu of block types and inserts the chosen
 * one at `insertIndex`.
 */
const BlockAddMenu = ({ insertIndex, variant, className }: Props) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  const choose = (type: BlockType) => {
    setOpen(false);
    insertBlockAt(type, insertIndex);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && open) {
      e.stopPropagation(); // close the menu only, keep the block selected
      setOpen(false);
    }
  };

  return (
    <div
      ref={rootRef}
      className={`${style.add_menu} ${className ?? ""}`}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={handleKeyDown}
    >
      <button
        type="button"
        className={
          variant === "icon" ? style.add_menu_icon : style.add_menu_button
        }
        onClick={() => setOpen((v) => !v)}
        aria-label={i18n.t("editor:block.addBelow")}
        aria-haspopup="menu"
        aria-expanded={open}
        title={i18n.t("editor:block.addBelow")}
      >
        <Svg type="plus" width="16px" height="16px" />
        {variant === "button" && <span>{i18n.t("editor:block.add")}</span>}
      </button>
      {open && (
        <div className={style.add_menu_list} role="menu">
          {ADDABLE_BLOCKS.map((b, i) => (
            <button
              key={b.type}
              type="button"
              role="menuitem"
              className={style.add_menu_item}
              onClick={() => choose(b.type)}
              autoFocus={i === 0}
            >
              <Svg type={b.icon} width="16px" height="16px" />
              <span>{i18n.t(b.label)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default BlockAddMenu;
