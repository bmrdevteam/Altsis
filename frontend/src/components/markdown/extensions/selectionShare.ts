/**
 * 지금 고른 글을 편집기 밖(Alter)에서 읽을 수 있게 한다.
 *
 * Alter 입력 칸을 누르면 편집기는 초점을 잃지만 고른 범위는 편집기 상태에 남는다.
 * 그래서 「이 부분 다듬어 줘」라고 물을 때 무엇을 골랐는지 화면 문맥에 실을 수 있다.
 * 한 화면에 편집기가 여럿이면 마지막으로 고르거나 초점을 받은 편집기를 본다.
 */
import { Extension, type Editor } from "@tiptap/core";

/** 서버가 화면 칸 하나에서 받는 길이(backend alter/core/screenContext.js)와 맞춘다. */
export const SHARED_SELECTION_MAX_CHARS = 4000;

let active: Editor | null = null;

/** 편집기에서 고른 글. 고른 것이 없으면 빈 문자열. */
export const selectedTextOf = (editor: Editor | null): string => {
  if (!editor || editor.isDestroyed) return "";
  const { from, to, empty } = editor.state.selection;
  if (empty) return "";
  return editor.state.doc.textBetween(from, to, "\n", " ").trim();
};

/** 마지막으로 쓴 편집기에서 고른 글(길면 앞에서 자른다). */
export const getSharedSelectionText = (): string =>
  Array.from(selectedTextOf(active))
    .slice(0, SHARED_SELECTION_MAX_CHARS)
    .join("");

/** 글을 넣을 편집기가 열려 있는가. */
export const hasActiveEditor = (): boolean =>
  !!active && !active.isDestroyed && active.isEditable;

/**
 * 마지막으로 쓴 편집기의 고른 자리에 글(마크다운)을 넣는다. 고른 것이 없으면 커서 자리에 넣는다.
 * 사용자가 누른 일이라 실행 취소 기록에 남는다(Ctrl+Z로 되돌린다).
 */
export const insertIntoActiveEditor = (markdown: string): boolean => {
  if (!active || !hasActiveEditor() || !markdown.trim()) return false;
  return active.chain().insertContent(markdown.trim()).run();
};

export const SelectionShare = Extension.create({
  name: "selectionShare",

  onFocus() {
    active = this.editor;
  },

  onSelectionUpdate() {
    active = this.editor;
  },

  onDestroy() {
    if (active === this.editor) active = null;
  },
});
