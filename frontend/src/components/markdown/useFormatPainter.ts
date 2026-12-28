import { useCallback, useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import type { Mark } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";

/** 옮기지 않는 서식: 갈 곳(링크)과 코드는 모양이 아니라 내용이다 */
const NOT_LOOKS = ["link", "code"];
const BLOCK_LOOKS = ["textAlign", "lineHeight", "indent"];

export type TPickedFormat = { marks: Mark[]; block: Record<string, unknown> };

/** 고른 곳의 첫 글자와 그 문단의 모양 */
export const pickFormat = ({ selection, doc, storedMarks }: EditorState): TPickedFormat => {
  let marks: readonly Mark[] | null = null;
  doc.nodesBetween(selection.from, selection.to, (node) => {
    if (!marks && node.isText) marks = node.marks;
    return !marks;
  });
  const { parent } = selection.$from;
  return {
    marks: (marks ?? storedMarks ?? selection.$from.marks()).filter(({ type }) => !NOT_LOOKS.includes(type.name)),
    block: Object.fromEntries(BLOCK_LOOKS.filter((name) => name in parent.attrs).map((name) => [name, parent.attrs[name]])),
  };
};

/** 고른 글에 그 모양을 입힌다. 고른 것이 없으면 커서가 있는 낱말에 */
export const paintFormat = ({ selection, schema }: EditorState, tr: Transaction, { marks, block }: TPickedFormat): boolean => {
  let { from, to } = selection;
  if (selection.empty) {
    const { parent, parentOffset } = selection.$from;
    if (!parent.isTextblock) return false;
    const text = parent.textBetween(0, parent.content.size, undefined, " ");
    const before = /\S*$/.exec(text.slice(0, parentOffset))![0].length;
    const after = /^\S*/.exec(text.slice(parentOffset))![0].length;
    [from, to] = [from - before, to + after];
  }
  if (from === to) return false;
  Object.values(schema.marks)
    .filter(({ name }) => !NOT_LOOKS.includes(name))
    .forEach((type) => tr.removeMark(from, to, type));
  marks.forEach((mark) => tr.addMark(from, to, mark));
  // 문단의 모양은 문단을 통째로 고르거나 여러 문단을 골랐을 때만 옮긴다
  tr.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock || !("textAlign" in node.attrs)) return true;
    if (from <= pos + 1 && to >= pos + node.nodeSize - 1) tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...block });
    return false;
  });
  return true;
};

/** 서식 복사: 누르면 지금 모양을 집고, 다음에 끌어 고른 글(또는 누른 낱말)에 한 번 입힌다. Esc로 그만둔다 */
export const useFormatPainter = (editor: Editor) => {
  const [picked, setPicked] = useState<TPickedFormat | null>(null);
  const toggle = useCallback(() => setPicked((now) => (now ? null : pickFormat(editor.state))), [editor]);

  useEffect(() => {
    if (!picked || editor.isDestroyed) return undefined;
    const { dom } = editor.view;
    dom.style.cursor = "copy";
    let waiting = 0;
    // 끌어 고른 것은 손을 뗀 뒤에 편집기에 들어온다. 손을 떼는 곳은 편집기 밖일 수도 있다
    const release = () => {
      waiting = window.setTimeout(() => {
        const { tr } = editor.state;
        if (paintFormat(editor.state, tr, picked)) editor.view.dispatch(tr);
        setPicked(null);
      }, 0);
    };
    const press = () => window.addEventListener("mouseup", release, { once: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setPicked(null);
    };
    dom.addEventListener("mousedown", press);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.clearTimeout(waiting);
      dom.style.cursor = "";
      dom.removeEventListener("mousedown", press);
      window.removeEventListener("mouseup", release);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [editor, picked]);

  return { painting: !!picked, toggle };
};
