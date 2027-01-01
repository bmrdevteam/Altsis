/**
 * 말로 쓰기가 글 편집기에 쓰는 일. 쓸 자리를 플러그인이 쥐고 있어, 말하는 동안 다른 곳을 고쳐도 말은 제자리에 이어진다.
 * 아직 바뀔 수 있는 말은 꾸밈으로만 보인다(저장 문자열에 들어가지 않는다).
 */
import type { Editor, JSONContent } from "@tiptap/core";
import { EditorState, Plugin, PluginKey, TextSelection, Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { minutesWord as t, TMinutes } from "components/voice/minutes";
import type { TVoiceTarget } from "components/voice/useVoiceDocument";

type TWriting = {
  /** 다음 말이 들어갈 자리 */
  at: number;
  /** 받아쓴 글의 첫 자리. 아직 없으면 null */
  from: number | null;
  /** 회의록을 넣은 자리 */
  minutes: { from: number; to: number } | null;
  hint: string;
};

const key = new PluginKey<TWriting | null>("altsisVoice");

const needsSpace = (state: EditorState, at: number) => {
  const { nodeBefore } = state.doc.resolve(at);
  return !!nodeBefore && (!nodeBefore.isText || !/\s$/.test(nodeBefore.text ?? ""));
};

const plugin = () =>
  new Plugin<TWriting | null>({
    key,
    state: {
      init: () => null,
      apply: (tr, was) => {
        const change = tr.getMeta(key) as Partial<TWriting> | undefined;
        const moved = was && {
          ...was,
          at: tr.mapping.map(was.at, 1),
          from: was.from === null ? null : tr.mapping.map(was.from, 1),
          minutes: was.minutes && { from: tr.mapping.map(was.minutes.from, 1), to: tr.mapping.map(was.minutes.to, -1) },
        };
        return change ? { at: 0, from: null, minutes: null, hint: "", ...moved, ...change } : moved;
      },
    },
    props: {
      decorations: (state) => {
        const writing = key.getState(state);
        if (!writing?.hint) return null;
        const text = (needsSpace(state, writing.at) ? " " : "") + writing.hint;
        return DecorationSet.create(state.doc, [
          Decoration.widget(
            writing.at,
            () => {
              const tail = document.createElement("span");
              tail.className = "altsis-voice-tail";
              tail.textContent = text;
              return tail;
            },
            { side: 1, key: text },
          ),
        ]);
      },
    },
  });

/** 글을 쓸 수 있는 자리. 커서가 그림이나 코드에 있으면 글 끝의 새 문단이다. */
const placeIn = (tr: Transaction): number => {
  const { $to } = tr.selection;
  if (tr.selection instanceof TextSelection && $to.parent.isTextblock && !$to.parent.type.spec.code) return $to.pos;
  const last = tr.doc.lastChild;
  if (last?.type.name !== "paragraph") tr.insert(tr.doc.content.size, tr.doc.type.schema.nodes.paragraph.create());
  return tr.doc.content.size - 1;
};

const heading = (text: string): JSONContent => ({ type: "heading", attrs: { level: 3 }, content: [{ type: "text", text }] });
const paragraph = (text: string): JSONContent => ({ type: "paragraph", ...(text ? { content: [{ type: "text", text }] } : {}) });
const list = (lines: string[]): JSONContent => ({ type: "bulletList", content: lines.map((line) => ({ type: "listItem", content: [paragraph(line)] })) });

/** 회의록의 모양: 안건, 정한 것, 할 일, 그 아래 받아쓴 글 */
export const minutesBlocks = ({ agenda, decisions, todos }: TMinutes): JSONContent[] => {
  const row = (type: "tableHeader" | "tableCell", cells: string[]) => ({ type: "tableRow", content: cells.map((cell) => ({ type, content: [paragraph(cell)] })) });
  return [
    ...(agenda.length ? [heading(t("agenda")), list(agenda)] : []),
    ...(decisions.length ? [heading(t("decisions")), list(decisions)] : []),
    ...(todos.length
      ? [
          heading(t("todos")),
          {
            type: "table",
            content: [row("tableHeader", [t("task"), t("who"), t("due")]), ...todos.map(({ task, who, due }) => row("tableCell", [task, who, due]))],
          },
        ]
      : []),
    heading(t("said")),
  ];
};

export const voiceTarget = (editor: Editor): TVoiceTarget => {
  const now = () => key.getState(editor.state) ?? null;
  const mark = (tr: Transaction, change: Partial<TWriting>) => tr.setMeta(key, change);
  return {
    begin: () => {
      if (!key.getState(editor.state)) editor.registerPlugin(plugin());
      const { tr } = editor.state;
      const at = placeIn(tr);
      // 낱말 사이에 말을 넣으면 뒤 낱말과 붙지 않게 한다
      const { nodeAfter } = tr.doc.resolve(at);
      if (nodeAfter?.isText && !/^\s/.test(nodeAfter.text ?? "")) tr.insertText(" ", at).setSelection(TextSelection.create(tr.doc, at));
      editor.view.dispatch(mark(tr, { at, from: null, minutes: null, hint: "" }));
    },
    write: (pieces) => {
      if (editor.isDestroyed) return;
      pieces.forEach(({ text, join, paragraph: fresh }) => {
        const writing = now();
        if (!writing) return;
        const { tr } = editor.state;
        let { at } = writing;
        /** 사람이 다른 곳으로 커서를 옮기지 않았으면 쓰는 곳을 따라간다 */
        const follows = tr.selection.empty && tr.selection.head === at;
        if (fresh && tr.doc.resolve(at).parentOffset > 0) {
          tr.split(at, 1, [{ type: editor.schema.nodes.paragraph }]);
          at = tr.mapping.map(at, 1);
        }
        const from = writing.from === null ? at : tr.mapping.map(writing.from, -1);
        const words = (!join && !fresh && needsSpace(editor.state, writing.at) ? " " : "") + text;
        tr.insertText(words, at);
        if (follows) tr.setSelection(TextSelection.create(tr.doc, at + words.length)).scrollIntoView();
        editor.view.dispatch(mark(tr, { at: at + words.length, from, hint: "" }));
      });
    },
    hint: (hint) => {
      if (editor.isDestroyed || !now() || now()?.hint === hint) return;
      editor.view.dispatch(mark(editor.state.tr.setMeta("addToHistory", false), { hint }));
    },
    addMinutes: (minutes) => {
      const writing = now();
      if (editor.isDestroyed || !writing || writing.from === null) return;
      const { tr } = editor.state;
      let start = tr.doc.resolve(writing.from);
      // 쓰던 글에 이어 말했으면 받아쓴 글만 새 문단으로 나눈다
      if (start.depth === 1 && start.parentOffset > 0) {
        tr.split(start.pos, 1, [{ type: editor.schema.nodes.paragraph }]);
        start = tr.doc.resolve(tr.mapping.map(writing.from, 1));
      }
      const place = start.before(1);
      const blocks = minutesBlocks(minutes).map((block) => editor.schema.nodeFromJSON(block));
      tr.insert(place, blocks);
      const size = blocks.reduce((sum, block) => sum + block.nodeSize, 0);
      // 옛 자리들은 넣은 만큼 저절로 밀린다
      editor.view.dispatch(mark(tr, { minutes: { from: place, to: place + size } }));
      (editor.view.nodeDOM(place) as HTMLElement | null)?.scrollIntoView?.({ block: "nearest" });
    },
    removeMinutes: () => {
      const made = now()?.minutes;
      if (editor.isDestroyed || !made || made.to <= made.from) return;
      editor.view.dispatch(mark(editor.state.tr.delete(made.from, made.to), { minutes: null }));
    },
  };
};
