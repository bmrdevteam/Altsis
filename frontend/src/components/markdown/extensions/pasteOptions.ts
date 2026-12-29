/**
 * 붙여넣기 선택. 붙여넣은 직후에 그 범위를 「서식 유지 / 문서에 맞춤 / 글자만」으로 다시 정할 수 있게 한다.
 *
 * 붙여넣기 자체는 건드리지 않는다. 붙여넣기 거래를 보고 범위만 기억했다가, 고르면 그 범위를 고친다.
 * 서식이 없는 글을 붙였으면 고를 것이 없으므로 기억하지 않는다. 다른 편집이 일어나면 잊는다.
 */
import { Extension, type Editor } from "@tiptap/core";
import { Fragment, Slice, type Node as PMNode } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorState, Transaction } from "@tiptap/pm/state";

export type PasteRange = { from: number; to: number };

type PasteMeta = { type: "dismiss" };

export const pastePluginKey = new PluginKey<PasteRange | null>("altsisPaste");

export const getPasteRange = (editor: Editor | null): PasteRange | null =>
  (editor && !editor.isDestroyed && pastePluginKey.getState(editor.state)) ||
  null;

/** 문서 서식으로 되돌릴 블록 속성(정렬·들여쓰기·줄 간격) */
const BLOCK_STYLE_DEFAULTS: Record<string, unknown> = {
  textAlign: null,
  indent: 0,
  lineHeight: null,
};

/** 문서 서식으로 되돌릴 표 칸 속성 */
const CELL_STYLE_DEFAULTS: Record<string, unknown> = {
  backgroundColor: null,
  verticalAlign: null,
  borderColor: null,
  borderStyle: null,
  borderWidth: null,
  padding: null,
};

/** 「문서에 맞춤」이 걷어 내는 글자 서식(색·크기·글꼴·형광펜). 굵게·기울임·링크는 뜻이 있으므로 남긴다. */
const LOOK_MARKS = ["textStyle", "highlight"];

const styleDefaultsFor = (node: PMNode): Record<string, unknown> | null => {
  if (node.type.name === "paragraph" || node.type.name === "heading") {
    return BLOCK_STYLE_DEFAULTS;
  }
  if (node.type.name === "tableCell" || node.type.name === "tableHeader") {
    return CELL_STYLE_DEFAULTS;
  }
  return null;
};

const hasOwnLook = (node: PMNode): boolean => {
  const defaults = styleDefaultsFor(node);
  if (!defaults) return false;
  return Object.keys(defaults).some(
    (key) => key in node.attrs && (node.attrs[key] ?? null) !== (defaults[key] ?? null) &&
      !(key === "indent" && !node.attrs[key])
  );
};

/** 범위 안에 고를 만한 서식이 있는가: 글자 서식, 문단이 아닌 블록, 블록·칸 꾸밈. */
export const rangeHasFormatting = (doc: PMNode, { from, to }: PasteRange): boolean => {
  let found = false;
  doc.nodesBetween(from, to, (node) => {
    if (found) return false;
    if (node.isText) {
      if (node.marks.length > 0) found = true;
      return false;
    }
    if (node.type.name === "doc" || node.type.name === "hardBreak") return true;
    if (node.type.name !== "paragraph" || hasOwnLook(node)) found = true;
    return !found;
  });
  return found;
};

/** 거래가 바꾼 범위(바뀐 뒤 문서 기준). 여러 단계가 있으면 모두 감싼다. */
const changedRange = (tr: Transaction): PasteRange | null => {
  let from = Infinity;
  let to = -Infinity;
  tr.mapping.maps.forEach((map, index) => {
    map.forEach((_oldStart, _oldEnd, newStart, newEnd) => {
      const rest = tr.mapping.slice(index + 1);
      from = Math.min(from, rest.map(newStart, -1));
      to = Math.max(to, rest.map(newEnd, 1));
    });
  });
  return from < to ? { from, to } : null;
};

const rememberPaste = (
  tr: Transaction,
  previous: PasteRange | null,
  _oldState: EditorState,
  newState: EditorState
): PasteRange | null => {
  const meta = tr.getMeta(pastePluginKey) as PasteMeta | undefined;
  if (meta?.type === "dismiss") return null;
  if (!tr.docChanged) return previous;
  if (tr.getMeta("uiEvent") !== "paste" && tr.getMeta("paste") !== true) {
    // 사용자가 한 편집이면 잊는다. 플러그인이 덧붙인 거래(표 고침 등)와 프로그램이 바꾼 거래
    // (특수 노드 변환, 그림 올리기 치환)는 사용자의 뜻이 아니므로 범위만 따라 옮긴다.
    const byProgram =
      tr.getMeta("appendedTransaction") || tr.getMeta("addToHistory") === false;
    if (!previous || !byProgram) return null;
    const from = tr.mapping.map(previous.from, -1);
    const to = tr.mapping.map(previous.to, 1);
    return from < to ? { from, to } : null;
  }

  const range = changedRange(tr);
  if (!range) return null;
  return rangeHasFormatting(newState.doc, range) ? range : null;
};

/** 범위의 글자를 줄 단위 보통 문단으로 만든 조각. 양 끝이 열려 있어 주변 문단과 이어 붙는다. */
const plainSlice = (state: EditorState, { from, to }: PasteRange): Slice => {
  const { paragraph } = state.schema.nodes;
  const lines = state.doc.textBetween(from, to, "\n", "").split("\n");
  const paragraphs = lines.map((line) =>
    paragraph.create(null, line ? state.schema.text(line) : undefined)
  );
  return new Slice(Fragment.fromArray(paragraphs), 1, 1);
};

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    pasteOptions: {
      /** 방금 붙여넣은 것을 글자만 남긴다. */
      pasteAsPlainText: () => ReturnType;
      /** 방금 붙여넣은 것의 색·크기·글꼴·정렬·칸 꾸밈을 걷어 문서 서식에 맞춘다. */
      pasteMatchDocument: () => ReturnType;
      /** 붙여넣기 선택을 닫는다(서식 유지). */
      dismissPasteOptions: () => ReturnType;
    };
  }
}

export const PasteOptions = Extension.create({
  name: "pasteOptions",

  addCommands() {
    // 붙여넣기와 한 묶음으로 되돌려지지 않게 실행 취소 기록을 끊는다.
    // 그래야 실행 취소 한 번이 「붙여넣은 모양」으로 돌아간다.
    const dismiss = (tr: Transaction) =>
      closeHistory(tr).setMeta(pastePluginKey, {
        type: "dismiss",
      } satisfies PasteMeta);

    return {
      pasteAsPlainText:
        () =>
        ({ state, tr, dispatch }) => {
          const range = pastePluginKey.getState(state);
          if (!range) return false;
          if (dispatch) {
            dismiss(tr.replaceRange(range.from, range.to, plainSlice(state, range)));
          }
          return true;
        },
      pasteMatchDocument:
        () =>
        ({ state, tr, dispatch }) => {
          const range = pastePluginKey.getState(state);
          if (!range) return false;
          if (dispatch) {
            LOOK_MARKS.forEach((name) => {
              const mark = state.schema.marks[name];
              if (mark) tr.removeMark(range.from, range.to, mark);
            });
            state.doc.nodesBetween(range.from, range.to, (node, pos) => {
              const defaults = styleDefaultsFor(node);
              if (defaults && hasOwnLook(node)) {
                tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...defaults });
              }
              return true;
            });
            dismiss(tr);
          }
          return true;
        },
      dismissPasteOptions:
        () =>
        ({ state, tr, dispatch }) => {
          if (!pastePluginKey.getState(state)) return false;
          if (dispatch) dismiss(tr);
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<PasteRange | null>({
        key: pastePluginKey,
        state: {
          init: () => null,
          apply: rememberPaste,
        },
      }),
    ];
  },
});
