/**
 * 양식 에디터의 서식 단추(굵게·기울임·밑줄)가 「지금 쓰고 있는 글 칸」에 명령을 보내는 길.
 *
 * 글 칸이 여러 개이고 단추는 바깥 도구 모음에 있으므로, 마지막으로 쓴 칸의 편집기를 기억해 둔다.
 * 예전 방식으로 열린 칸(지원하지 않는 내용이 든 칸)에서는 브라우저 명령으로 되돌아간다.
 */
import type { Editor } from "@tiptap/core";

export type RichTextCommand = "bold" | "italic" | "underline";

let activeEditor: Editor | null = null;

export const setActiveRichTextEditor = (editor: Editor | null): void => {
  activeEditor = editor;
};

/** 사라진 편집기를 기억에서 지운다. */
export const releaseRichTextEditor = (editor: Editor): void => {
  if (activeEditor === editor) activeEditor = null;
};

const legacyTarget = (): boolean => {
  const el = document.activeElement as HTMLElement | null;
  const selection = window.getSelection();
  const anchor = selection?.anchorNode?.parentElement ?? null;
  const inLegacy = (node: HTMLElement | null) =>
    !!node?.closest("[data-legacy-rich-text]");
  return inLegacy(el) || inLegacy(anchor);
};

export const runRichTextCommand = (command: RichTextCommand): void => {
  if (activeEditor && !activeEditor.isDestroyed && !legacyTarget()) {
    const chain = activeEditor.chain().focus();
    if (command === "bold") chain.toggleBold().run();
    else if (command === "italic") chain.toggleItalic().run();
    else chain.toggleUnderline().run();
    return;
  }
  // 예전 방식 칸: 브라우저 명령밖에 길이 없다.
  document.execCommand(command);
};
