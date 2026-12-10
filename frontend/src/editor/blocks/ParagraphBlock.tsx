import React, { useCallback, useRef, useLayoutEffect } from "react";
import DOMPurify from "dompurify";
import style from "../editor.module.scss";
import { placeCaretAtEnd } from "../functions/caret";
import useEditorStore from "../store/useEditorStore";
import { ParagraphBlockData } from "../types";

type Props = { blockId: string; index: number };

const ParagraphBlock = (props: Props) => {
  const block = useEditorStore((s) => s.blocks[props.index]);
  const mode = useEditorStore((s) => s.mode);
  const contentRef = useRef<HTMLDivElement>(null);
  const lastTextRef = useRef<string>("");

  const data = block?.data as ParagraphBlockData | undefined;

  const externalRevision = useEditorStore((s) => s.externalRevision);
  const lastRevisionRef = useRef<number>(externalRevision);

  // Sync content from store when it changed outside this element's own
  // typing. While focused we normally leave the DOM alone (so the caret does
  // not jump), but undo/redo/load bump externalRevision and must win.
  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const newText = data?.text || "";
    const isFocused = document.activeElement === el;
    const forced = lastRevisionRef.current !== externalRevision;
    lastRevisionRef.current = externalRevision;
    if (lastTextRef.current === newText) return;
    if (isFocused && !forced) return;
    el.innerHTML = DOMPurify.sanitize(newText);
    lastTextRef.current = newText;
    if (isFocused) placeCaretAtEnd(el);
  }, [data?.text, externalRevision]);

  const handleInput = useCallback(
    (e: React.FormEvent<HTMLDivElement>) => {
      const html = e.currentTarget.innerHTML;
      lastTextRef.current = html;
      useEditorStore.setState((state) => {
        const b = state.blocks[props.index];
        if (b) {
          (b.data as ParagraphBlockData).text = html;
        }
      });
      useEditorStore.getState().markDirty();
    },
    [props.index]
  );

  const handleBlur = useCallback(() => {
    useEditorStore.getState().saveSnapshot();
  }, []);

  if (!block) return null;

  return (
    <div className={style.block} style={{ display: "flex", alignItems: "center" }}>
      <div
        ref={contentRef}
        style={{
          fontSize: data?.fontSize,
          textAlign: data?.textAlign,
          fontWeight: data?.fontWeight,
          fontFamily: data?.fontFamily,
          width: "100%",
          outline: "none",
        }}
        onInput={handleInput}
        onBlur={handleBlur}
        placeholder="입력"
        contentEditable={mode === "edit"}
        suppressContentEditableWarning
      />
    </div>
  );
};

export default React.memo(ParagraphBlock);
