import { useEffect } from "react";
import useEditorStore from "../store/useEditorStore";

/** Typing into a form field (sidebar inputs, popups): leave every key alone. */
function isFormField(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

/** Typing into a text block or table cell. */
function isRichText(el: Element | null): el is HTMLElement {
  return !!el && (el as HTMLElement).isContentEditable;
}

/**
 * Editor keyboard shortcuts. Exported for tests; use useEditorShortcuts in
 * components.
 *
 * Anywhere in the editor:
 *   ⌘/Ctrl+S save · ⌘/Ctrl+Z undo · ⌘/Ctrl+Shift+Z redo · ⌘/Ctrl+\ sidebar
 * With a block selected (edit mode, no popup, not in a form field):
 *   ⌘/Ctrl+D duplicate · ⌘/Ctrl+Shift+↑/↓ move
 *   Esc: leave the text you are typing in (block stays selected), or, when
 *        not typing, clear the selection
 *   Delete/Backspace when not typing and no table cell is selected: remove
 *        the block and select a neighbour
 */
export function handleEditorKeyDown(e: KeyboardEvent, FormAPI: any) {
  if (e.isComposing) return;
  const store = useEditorStore.getState();
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  const target = (e.target as Element | null) ?? document.activeElement;

  // ----- Form-wide shortcuts -----
  // 창이 떠 있으면 그 뒤의 양식을 되돌리지 않는다. 창 안의 입력 칸은 브라우저가 되돌린다.
  if (mod && key === "z" && store.isModalOpen) return;
  if (mod && key === "z" && e.shiftKey) {
    if (store.future.length === 0) return;
    e.preventDefault();
    store.redo();
    return;
  }
  if (mod && key === "z") {
    // While typing there may be no snapshot yet (blur takes it). Take one first.
    store.saveSnapshot();
    if (useEditorStore.getState().history.length <= 1) return;
    e.preventDefault();
    store.undo();
    return;
  }
  if (mod && key === "s") {
    e.preventDefault();
    store.saveForm(FormAPI);
    return;
  }
  if (mod && e.key === "\\") {
    e.preventDefault();
    store.setSidebarOpen(!store.sidebarOpen);
    return;
  }

  // ----- Block shortcuts -----
  const blockId = store.selectedBlockId;
  if (!blockId || store.mode !== "edit" || store.isModalOpen) return;
  if (isFormField(target)) return;

  const index = store.getBlockIndex(blockId);
  if (index < 0) return;
  const typing = isRichText(target);

  if (mod && key === "d" && !e.shiftKey) {
    e.preventDefault(); // browser bookmark
    store.saveSnapshot();
    store.duplicateBlock(blockId);
    return;
  }

  if (mod && e.shiftKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
    e.preventDefault();
    const to = e.key === "ArrowUp" ? index - 1 : index + 1;
    if (to < 0 || to >= store.blocks.length) return;
    store.saveSnapshot();
    store.moveBlock(index, to);
    return;
  }

  if (e.key === "Escape") {
    e.preventDefault();
    if (typing) {
      (target as HTMLElement).blur();
    } else {
      store.selectBlock(null);
    }
    return;
  }

  // A selected table cell means the user is working inside the table:
  // Delete/Backspace must never remove the whole table from there.
  const inTableCell = store.selectedCellPosition !== null;
  if (
    (e.key === "Delete" || e.key === "Backspace") &&
    !typing &&
    !mod &&
    !inTableCell
  ) {
    e.preventDefault();
    store.removeBlock(blockId);
    const remaining = useEditorStore.getState().blocks;
    const neighbour = remaining[Math.min(index, remaining.length - 1)];
    store.selectBlock(neighbour ? neighbour.id : null);
  }
}

export default function useEditorShortcuts(FormAPI: any) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => handleEditorKeyDown(e, FormAPI);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [FormAPI]);
}
