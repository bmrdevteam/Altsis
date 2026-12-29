/**
 * 찾기·바꾸기. 결과를 문서 위 꾸밈(decoration)으로 표시하고, 문서 자체는 바꾸기를 누를 때만 바뀐다.
 *
 * 상태(찾는 말·결과·지금 결과·창 열림)는 플러그인이 갖고, 화면(FindPanel)은 그 상태를 읽기만 한다.
 * 꾸밈은 저장 문자열에 들어가지 않으므로 왕복 계약과 무관하다.
 */
import { Extension, type Editor } from "@tiptap/core";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import {
  findMatches,
  matchIndexFrom,
  stepMatchIndex,
  type FindMatch,
} from "../findMatches";

export type FindState = {
  open: boolean;
  query: string;
  matches: FindMatch[];
  index: number;
};

type FindMeta =
  | { type: "open"; query?: string }
  | { type: "close" }
  | { type: "query"; query: string }
  | { type: "index"; index: number }
  /** 바꾼 뒤: 바꿔 넣은 글 뒤(pos)의 첫 결과를 가리킨다. 바꾼 글 안에 찾는 말이 있어도 맴돌지 않는다. */
  | { type: "resume"; pos: number };

export const findPluginKey = new PluginKey<FindState>("altsisFind");

export const FIND_MATCH_CLASS = "altsis-find-match";
export const FIND_CURRENT_CLASS = "altsis-find-current";

const EMPTY: FindState = { open: false, query: "", matches: [], index: -1 };

/** 창을 열 때 미리 넣을 말: 한 블록 안에서 고른 짧은 글. */
const MAX_PREFILL = 100;

export const getFindState = (editor: Editor | null): FindState =>
  (editor && !editor.isDestroyed && findPluginKey.getState(editor.state)) ||
  EMPTY;

const withQuery = (
  state: EditorState,
  previous: FindState,
  query: string
): FindState => {
  const matches = findMatches(state.doc, query);
  return {
    ...previous,
    query,
    matches,
    index: matchIndexFrom(matches, state.selection.from),
  };
};

const reduce = (
  tr: Transaction,
  previous: FindState,
  state: EditorState
): FindState => {
  const meta = tr.getMeta(findPluginKey) as FindMeta | undefined;
  if (meta?.type === "close") return EMPTY;
  if (meta?.type === "open") {
    const opened = { ...previous, open: true };
    return meta.query ? withQuery(state, opened, meta.query) : opened;
  }
  if (meta?.type === "query") return withQuery(state, previous, meta.query);
  if (meta?.type === "index") return { ...previous, index: meta.index };
  if (meta?.type === "resume") {
    const matches = findMatches(state.doc, previous.query);
    return { ...previous, matches, index: matchIndexFrom(matches, meta.pos) };
  }
  if (!tr.docChanged || !previous.query) return previous;

  // 문서가 바뀌면 다시 찾는다. 지금 결과는 같은 번호를 지키되 범위를 넘지 않게 한다.
  const matches = findMatches(state.doc, previous.query);
  const index =
    matches.length === 0 ? -1 : Math.min(Math.max(previous.index, 0), matches.length - 1);
  return { ...previous, matches, index };
};

const selectMatch = (tr: Transaction, match: FindMatch): Transaction =>
  tr
    .setSelection(TextSelection.create(tr.doc, match.from, match.to))
    .scrollIntoView();

const prefillFromSelection = (state: EditorState): string => {
  const { from, to, $from, $to } = state.selection;
  if (from === to || !$from.sameParent($to)) return "";
  const text = state.doc.textBetween(from, to, "", "");
  return text.length <= MAX_PREFILL ? text : "";
};

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    findReplace: {
      openFind: () => ReturnType;
      closeFind: () => ReturnType;
      setFindQuery: (query: string) => ReturnType;
      /** 지금 결과를 고르고 화면에 보이게 한다(번호는 그대로). */
      revealFind: () => ReturnType;
      findNext: () => ReturnType;
      findPrevious: () => ReturnType;
      replaceMatch: (replacement: string) => ReturnType;
      replaceAllMatches: (replacement: string) => ReturnType;
    };
  }
}

export const FindReplace = Extension.create({
  name: "findReplace",

  addCommands() {
    const step =
      (delta: 1 | -1) =>
      ({ state, tr, dispatch }: { state: EditorState; tr: Transaction; dispatch?: (tr: Transaction) => void }) => {
        const find = findPluginKey.getState(state) ?? EMPTY;
        const index = stepMatchIndex(find.index, find.matches.length, delta);
        if (index < 0) return false;
        if (dispatch) {
          selectMatch(tr, find.matches[index]).setMeta(findPluginKey, {
            type: "index",
            index,
          } satisfies FindMeta);
        }
        return true;
      };

    return {
      openFind:
        () =>
        ({ state, tr, dispatch }) => {
          if (dispatch) {
            tr.setMeta(findPluginKey, {
              type: "open",
              query: prefillFromSelection(state),
            } satisfies FindMeta);
          }
          return true;
        },
      closeFind:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(findPluginKey, { type: "close" } satisfies FindMeta);
          return true;
        },
      setFindQuery:
        (query: string) =>
        ({ tr, dispatch }) => {
          if (dispatch) {
            tr.setMeta(findPluginKey, { type: "query", query } satisfies FindMeta);
          }
          return true;
        },
      revealFind:
        () =>
        ({ state, tr, dispatch }) => {
          // 같은 chain의 앞 명령이 바꾼 상태를 읽어야 하므로 tr을 적용한 상태에서 본다.
          const find = findPluginKey.getState(state.apply(tr)) ?? EMPTY;
          const match = find.matches[find.index];
          if (!match) return false;
          if (dispatch) selectMatch(tr, match);
          return true;
        },
      findNext: () => step(1),
      findPrevious: () => step(-1),
      replaceMatch:
        (replacement: string) =>
        ({ state, tr, dispatch }) => {
          const find = findPluginKey.getState(state) ?? EMPTY;
          const match = find.matches[find.index];
          if (!match) return false;
          if (dispatch) {
            if (replacement) tr.insertText(replacement, match.from, match.to);
            else tr.delete(match.from, match.to);
            tr.setMeta(findPluginKey, {
              type: "resume",
              pos: match.from + replacement.length,
            } satisfies FindMeta);
          }
          return true;
        },
      replaceAllMatches:
        (replacement: string) =>
        ({ state, tr, dispatch }) => {
          const find = findPluginKey.getState(state) ?? EMPTY;
          if (find.matches.length === 0) return false;
          if (dispatch) {
            // 뒤에서부터 바꿔야 앞쪽 자리가 밀리지 않는다. 거래 하나라 실행 취소 한 번에 되돌아간다.
            for (let i = find.matches.length - 1; i >= 0; i -= 1) {
              const { from, to } = find.matches[i];
              if (replacement) tr.insertText(replacement, from, to);
              else tr.delete(from, to);
            }
          }
          return true;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      "Mod-f": () => this.editor.commands.openFind(),
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<FindState>({
        key: findPluginKey,
        state: {
          init: () => EMPTY,
          apply: (tr, previous, _old, next) => reduce(tr, previous, next),
        },
        props: {
          decorations(state) {
            const find = findPluginKey.getState(state);
            if (!find || find.matches.length === 0) return null;
            return DecorationSet.create(
              state.doc,
              find.matches.map((match, i) =>
                Decoration.inline(match.from, match.to, {
                  class:
                    i === find.index
                      ? `${FIND_MATCH_CLASS} ${FIND_CURRENT_CLASS}`
                      : FIND_MATCH_CLASS,
                })
              )
            );
          },
        },
      }),
    ];
  },
});
