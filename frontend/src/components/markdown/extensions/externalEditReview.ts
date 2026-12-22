/**
 * 바깥에서 문서를 통째로 바꿨을 때(Alter 초안 반영) 무엇이 바뀌었는지 보여 주고 되돌릴 수 있게 한다.
 *
 * 바깥 값은 실행 취소 기록에 넣지 않고 들어온다(MarkdownEditor의 외부 동기화). 그래서 Alter가
 * 문서를 덮어쓰면 Ctrl+Z로 돌아갈 길이 없었다. 이 플러그인은 바뀌기 전 문서를 쥐고 있다가
 * 「되돌리기」를 누르면 그대로 되돌린다. 바뀐 블록은 꾸밈으로 표시한다(저장 문자열에 들어가지 않는다).
 *
 * 어느 변경이 「검토할 변경」인지는 편집기가 알 수 없으므로, 바꾸는 쪽이 바꾸기 직전에
 * announceExternalEdit(이름)로 알린다. 알림 없는 바깥 변경(임시 저장 되살리기, 처음 불러오기)은 검토하지 않는다.
 */
import { Extension, type Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export type ReviewRange = { from: number; to: number };

export type ExternalEditReview = {
  /** 누가 바꿨는지(예: "Alter") */
  label: string;
  /** 바뀌기 전 문서 */
  previous: PMNode;
  /** 바뀐 블록들(지금 문서 기준) */
  ranges: ReviewRange[];
  /** 바뀐 곳 수. 블록이 지워지기만 한 경우에도 1 이상이다. */
  count: number;
};

type ReviewMeta = { type: "clear" };

export const reviewPluginKey = new PluginKey<ExternalEditReview | null>(
  "altsisExternalEditReview"
);

export const REVIEW_CHANGED_CLASS = "altsis-review-changed";

/** 알림이 유효한 시간. 알린 뒤 화면이 다시 그려지고 편집기에 값이 들어올 때까지면 충분하다. */
const ANNOUNCE_WINDOW_MS = 3000;

let pending: { label: string; at: number } | null = null;

/** 곧 문서를 통째로 바꾼다고 알린다. 다음 한 번의 바깥 변경이 검토 대상이 된다. */
export const announceExternalEdit = (label: string): void => {
  pending = { label, at: Date.now() };
};

const takeAnnouncement = (): string | null => {
  const current = pending;
  pending = null;
  if (!current || Date.now() - current.at > ANNOUNCE_WINDOW_MS) return null;
  return current.label;
};

export const getExternalEditReview = (
  editor: Editor | null
): ExternalEditReview | null =>
  (editor && !editor.isDestroyed && reviewPluginKey.getState(editor.state)) ||
  null;

/**
 * 두 문서를 맨 바깥 블록 단위로 견준다. 앞뒤에서 같은 블록을 걷어 내고 남은 가운데가 바뀐 곳이다.
 * 블록 하나 안의 작은 차이도 그 블록 전체를 바뀐 것으로 본다.
 */
export const diffTopLevelBlocks = (
  before: PMNode,
  after: PMNode
): { ranges: ReviewRange[]; count: number } => {
  const max = Math.min(before.childCount, after.childCount);
  let prefix = 0;
  while (prefix < max && before.child(prefix).eq(after.child(prefix)))
    prefix += 1;
  let suffix = 0;
  while (
    suffix < max - prefix &&
    before
      .child(before.childCount - 1 - suffix)
      .eq(after.child(after.childCount - 1 - suffix))
  ) {
    suffix += 1;
  }

  const ranges: ReviewRange[] = [];
  let pos = 0;
  after.forEach((node, _offset, index) => {
    if (index >= prefix && index < after.childCount - suffix) {
      ranges.push({ from: pos, to: pos + node.nodeSize });
    }
    pos += node.nodeSize;
  });
  const removed = before.childCount - prefix - suffix;
  return { ranges, count: Math.max(ranges.length, removed > 0 ? 1 : 0) };
};

/** 거래가 옛 문서 전체를 갈아 끼웠는가(setContent). */
const replacesWholeDoc = (tr: Transaction, oldState: EditorState): boolean => {
  const first = tr.mapping.maps[0];
  if (!first) return false;
  let whole = false;
  first.forEach((oldStart, oldEnd) => {
    if (oldStart === 0 && oldEnd === oldState.doc.content.size) whole = true;
  });
  return whole;
};

const reduce = (
  tr: Transaction,
  previous: ExternalEditReview | null,
  oldState: EditorState,
  newState: EditorState
): ExternalEditReview | null => {
  const meta = tr.getMeta(reviewPluginKey) as ReviewMeta | undefined;
  if (meta?.type === "clear") return null;
  if (!tr.docChanged) return previous;

  const byProgram =
    tr.getMeta("addToHistory") === false || !!tr.getMeta("appendedTransaction");

  if (byProgram && replacesWholeDoc(tr, oldState)) {
    const label = takeAnnouncement();
    if (!label) return null;
    const { ranges, count } = diffTopLevelBlocks(oldState.doc, newState.doc);
    return count > 0 ? { label, previous: oldState.doc, ranges, count } : null;
  }

  if (!previous) return null;
  // 사용자가 고치기 시작하면 받아들인 것으로 본다. 되돌리면 그 고친 것까지 잃기 때문이다.
  if (!byProgram) return null;
  // 프로그램이 이어서 바꾼 것(특수 노드 변환 등)은 표시 자리만 따라 옮긴다.
  const ranges = previous.ranges
    .map(({ from, to }) => ({
      from: tr.mapping.map(from, 1),
      to: tr.mapping.map(to, -1),
    }))
    .filter(({ from, to }) => from < to);
  return { ...previous, ranges };
};

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    externalEditReview: {
      /** 바뀌기 전 문서로 되돌린다. */
      revertExternalEdit: () => ReturnType;
      /** 바뀐 것을 받아들이고 표시를 지운다. */
      acceptExternalEdit: () => ReturnType;
    };
  }
}

export const ExternalEditReviewExtension = Extension.create({
  name: "externalEditReview",

  addCommands() {
    const clear = (tr: Transaction) =>
      tr.setMeta(reviewPluginKey, { type: "clear" } satisfies ReviewMeta);

    return {
      revertExternalEdit:
        () =>
        ({ state, tr, dispatch }) => {
          const review = reviewPluginKey.getState(state);
          if (!review) return false;
          if (dispatch) {
            clear(
              tr.replaceWith(0, state.doc.content.size, review.previous.content)
            );
          }
          return true;
        },
      acceptExternalEdit:
        () =>
        ({ state, tr, dispatch }) => {
          if (!reviewPluginKey.getState(state)) return false;
          if (dispatch) clear(tr);
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<ExternalEditReview | null>({
        key: reviewPluginKey,
        state: {
          init: () => null,
          apply: reduce,
        },
        props: {
          decorations(state) {
            const review = reviewPluginKey.getState(state);
            if (!review || review.ranges.length === 0) return null;
            return DecorationSet.create(
              state.doc,
              review.ranges.map(({ from, to }) =>
                Decoration.node(from, to, { class: REVIEW_CHANGED_CLASS })
              )
            );
          },
        },
      }),
    ];
  },
});
