import i18n from "i18n";
import React, { useEffect, useRef, useState } from "react";
import style from "../editor.module.scss";
import useEditorStore from "../store/useEditorStore";

/**
 * Form title in the editor header. Click (edit mode) to rename in place:
 * Enter or leaving the field applies the change (one undo step), Esc cancels.
 * A blank title is refused, because a form cannot be saved without one.
 */
const TitleEditor = () => {
  const title = useEditorStore((s) => s.title);
  const mode = useEditorStore((s) => s.mode);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const inputRef = useRef<HTMLInputElement>(null);
  // Set once editing has ended (applied or cancelled), so the blur that
  // follows Enter/Esc does not apply the draft a second time.
  const finishedRef = useRef(false);

  useEffect(() => {
    if (!editing) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editing]);

  // Leaving edit mode (e.g. switching to preview) ends title editing.
  useEffect(() => {
    if (mode !== "edit") setEditing(false);
  }, [mode]);

  const startEditing = () => {
    finishedRef.current = false;
    setDraft(title);
    setEditing(true);
  };

  const commit = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const next = draft.trim();
    if (!next) {
      useEditorStore
        .getState()
        .showToast(i18n.t("editor:form.titleRequired"), "error");
    } else if (next !== title) {
      useEditorStore.getState().setTitle(next);
    }
    setEditing(false);
  };

  const cancel = () => {
    finishedRef.current = true;
    setEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === "Enter") {
      e.preventDefault();
      commit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      cancel();
    } else if (mod && e.key.toLowerCase() === "z") {
      // Undo/redo the text in this field, not the form.
      e.stopPropagation();
    } else if (mod && e.key.toLowerCase() === "s") {
      // Apply the new title first; the editor's save shortcut runs after.
      commit();
    }
  };

  if (editing) {
    return (
      <div className={style.title}>
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={handleKeyDown}
          aria-label={i18n.t("editor:form.titleAria")}
          maxLength={200}
        />
      </div>
    );
  }

  if (mode !== "edit") {
    return (
      <div className={style.title}>
        <span>{title || i18n.t("editor:form.untitled")}</span>
      </div>
    );
  }

  return (
    <div className={style.title}>
      <button
        type="button"
        className={style.title_button}
        onClick={startEditing}
        title={i18n.t("editor:form.rename")}
      >
        <span>{title || i18n.t("editor:form.untitled")}</span>
      </button>
    </div>
  );
};

export default TitleEditor;
