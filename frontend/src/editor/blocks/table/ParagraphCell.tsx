import React, { useCallback, useRef, useLayoutEffect } from "react";
import DOMPurify from "dompurify";
import style from "../../editor.module.scss";
import { placeCaretAtEnd } from "../../functions/caret";
import useEditorStore from "../../store/useEditorStore";
import { TableBlockData } from "../../types";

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
  const contentRef = useRef<HTMLDivElement>(null);
  const lastTextRef = useRef<string>("");

  const externalRevision = useEditorStore((s) => s.externalRevision);
  const lastRevisionRef = useRef<number>(externalRevision);

  // Sync content from store when it changed outside this element's own
  // typing. While focused we normally leave the DOM alone (so the caret does
  // not jump), but undo/redo/load bump externalRevision and must win.
  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const newText = cell?.data?.text || "";
    const isFocused = document.activeElement === el;
    const forced = lastRevisionRef.current !== externalRevision;
    lastRevisionRef.current = externalRevision;
    if (lastTextRef.current === newText) return;
    if (isFocused && !forced) return;
    el.innerHTML = DOMPurify.sanitize(newText);
    lastTextRef.current = newText;
    if (isFocused) placeCaretAtEnd(el);
  }, [cell?.data?.text, externalRevision]);

  const handleInput = useCallback(
    (e: React.FormEvent<HTMLDivElement>) => {
      const html = e.currentTarget.innerHTML;
      lastTextRef.current = html;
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
    <div
      ref={contentRef}
      contentEditable={mode === "edit"}
      suppressContentEditableWarning
      className={style.cell}
      style={{ textAlign: cell?.align }}
      onInput={handleInput}
      onBlur={handleBlur}
    />
  );
};

export default React.memo(ParagraphCell);
