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
import i18n from "i18n";
import { Extension, type Editor } from "@tiptap/core";
import { dropEditorTrailingParagraph } from "../serializeEditorMarkdown";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/** 바뀐 한 곳. 이어진 블록 묶음 하나다. */
export type ReviewHunk = {
  /** 지금 문서에서 새로 들어온 블록들의 자리. 지워지기만 한 곳은 from과 to가 같다. */
  from: number;
  to: number;
  /** 그 자리에 원래 있던 블록들. 되돌리면 이것이 돌아온다. */
  removed: PMNode[];
};

export type ExternalEditReview = {
  /** 누가 바꿨는지(예: "Alter") */
  label: string;
  /** 바뀐 곳들(문서 앞에서부터) */
  hunks: ReviewHunk[];
  /** 바뀐 곳을 모두 되돌렸을 때 부른다. 본문과 함께 바꾼 편집기 밖의 값(제목)을 돌려놓는 자리다. */
  onReverted?: () => void;
};

type ReviewMeta = { type: "clear" } | { type: "reverted"; index: number };

export const reviewPluginKey = new PluginKey<ExternalEditReview | null>(
  "altsisExternalEditReview"
);

export const REVIEW_CHANGED_CLASS = "altsis-review-changed";
export const REVIEW_REVERT_CLASS = "altsis-review-revert";
export const REVIEW_REMOVED_CLASS = "altsis-review-removed";

/** 블록 수의 곱이 이보다 크면 가운데를 한 곳으로 묶는다(견줌 표가 너무 커지지 않게). */
const MAX_DIFF_CELLS = 400_000;

/** 알림이 유효한 시간. 알린 뒤 화면이 다시 그려지고 편집기에 값이 들어올 때까지면 충분하다. */
const ANNOUNCE_WINDOW_MS = 3000;

type Announcement = Pick<ExternalEditReview, "label" | "onReverted">;

let pending: (Announcement & { at: number }) | null = null;

/**
 * 곧 문서를 통째로 바꾼다고 알린다. 다음 한 번의 바깥 변경이 검토 대상이 된다.
 * 제목처럼 편집기 밖의 값도 함께 바꾸면 onReverted에서 돌려놓는다.
 */
export const announceExternalEdit = (
  label: string,
  onReverted?: () => void
): void => {
  pending = { label, onReverted, at: Date.now() };
};

const takeAnnouncement = (): Announcement | null => {
  const current = pending;
  pending = null;
  if (!current || Date.now() - current.at > ANNOUNCE_WINDOW_MS) return null;
  return { label: current.label, onReverted: current.onReverted };
};

export const getExternalEditReview = (
  editor: Editor | null
): ExternalEditReview | null =>
  (editor && !editor.isDestroyed && reviewPluginKey.getState(editor.state)) ||
  null;

type IndexHunk = {
  oldFrom: number;
  oldTo: number;
  newFrom: number;
  newTo: number;
};

/** 가장 긴 공통 블록 줄(LCS)로 가운데를 여러 곳으로 나눈다. */
const splitMiddle = (a: PMNode[], b: PMNode[]): IndexHunk[] => {
  const n = a.length;
  const m = b.length;
  if (n === 0 || m === 0 || n * m > MAX_DIFF_CELLS) {
    return [{ oldFrom: 0, oldTo: n, newFrom: 0, newTo: m }];
  }
  const width = m + 1;
  const table = new Uint16Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      table[i * width + j] = a[i].eq(b[j])
        ? table[(i + 1) * width + j + 1] + 1
        : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    }
  }
  const hunks: IndexHunk[] = [];
  let i = 0;
  let j = 0;
  let start: { i: number; j: number } | null = null;
  const close = () => {
    if (!start) return;
    hunks.push({ oldFrom: start.i, oldTo: i, newFrom: start.j, newTo: j });
    start = null;
  };
  while (i < n || j < m) {
    if (i < n && j < m && a[i].eq(b[j])) {
      close();
      i += 1;
      j += 1;
      continue;
    }
    if (!start) start = { i, j };
    const dropOld =
      j >= m ||
      (i < n && table[(i + 1) * width + j] >= table[i * width + j + 1]);
    if (dropOld) i += 1;
    else j += 1;
  }
  close();
  return hunks;
};

const childrenOf = (node: PMNode, from: number, to: number): PMNode[] => {
  const out: PMNode[] = [];
  for (let index = from; index < to; index += 1) out.push(node.child(index));
  return out;
};

/**
 * 두 문서를 맨 바깥 블록 단위로 견줘 바뀐 곳들을 낸다.
 * 블록 하나 안의 작은 차이도 그 블록 전체를 바뀐 것으로 본다.
 */
export const diffTopLevelBlocks = (
  beforeDoc: PMNode,
  afterDoc: PMNode
): ReviewHunk[] => {
  // 편집기가 스스로 붙인 끝 빈 문단은 견주지 않는다(저장하지 않는 것과 같은 규칙). 견주면 고친 곳보다 한 곳 더
  // (빈 「지워짐」) 세고, 되돌리면 끝에 빈 문단이 하나 더 붙었다(#2485). 끝 블록 하나만 떼므로 앞 블록 자리는 같다.
  const before = dropEditorTrailingParagraph(beforeDoc);
  const after = dropEditorTrailingParagraph(afterDoc);
  const max = Math.min(before.childCount, after.childCount);
  let prefix = 0;
  while (prefix < max && before.child(prefix).eq(after.child(prefix))) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < max - prefix &&
    before
      .child(before.childCount - 1 - suffix)
      .eq(after.child(after.childCount - 1 - suffix))
  ) {
    suffix += 1;
  }

  const oldMiddle = childrenOf(before, prefix, before.childCount - suffix);
  const newMiddle = childrenOf(after, prefix, after.childCount - suffix);
  if (oldMiddle.length === 0 && newMiddle.length === 0) return [];

  // 새 문서에서 각 블록이 시작하는 자리
  const starts: number[] = [];
  let pos = 0;
  after.forEach((node) => {
    starts.push(pos);
    pos += node.nodeSize;
  });
  starts.push(pos);

  return splitMiddle(oldMiddle, newMiddle).map((hunk) => ({
    from: starts[prefix + hunk.newFrom],
    to: starts[prefix + hunk.newTo],
    removed: oldMiddle.slice(hunk.oldFrom, hunk.oldTo),
  }));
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

const mapHunks = (hunks: ReviewHunk[], tr: Transaction): ReviewHunk[] =>
  hunks.map((hunk) => {
    const from = tr.mapping.map(hunk.from, 1);
    const to = hunk.to > hunk.from ? tr.mapping.map(hunk.to, -1) : from;
    return { ...hunk, from, to: Math.max(from, to) };
  });

const reduce = (
  tr: Transaction,
  previous: ExternalEditReview | null,
  oldState: EditorState,
  newState: EditorState
): ExternalEditReview | null => {
  const meta = tr.getMeta(reviewPluginKey) as ReviewMeta | undefined;
  if (meta?.type === "clear") return null;
  if (meta?.type === "reverted" && previous) {
    const rest = previous.hunks.filter((_hunk, index) => index !== meta.index);
    return rest.length > 0 ? { ...previous, hunks: mapHunks(rest, tr) } : null;
  }
  if (!tr.docChanged) return previous;

  const byProgram =
    tr.getMeta("addToHistory") === false || !!tr.getMeta("appendedTransaction");

  if (byProgram && replacesWholeDoc(tr, oldState)) {
    const announced = takeAnnouncement();
    if (!announced) return null;
    const hunks = diffTopLevelBlocks(oldState.doc, newState.doc);
    return hunks.length > 0 ? { ...announced, hunks } : null;
  }

  if (!previous) return null;
  // 사용자가 고치기 시작하면 받아들인 것으로 본다. 되돌리면 그 고친 것까지 잃기 때문이다.
  if (!byProgram) return null;
  // 프로그램이 이어서 바꾼 것(특수 노드 변환 등)은 표시 자리만 따라 옮긴다.
  return { ...previous, hunks: mapHunks(previous.hunks, tr) };
};

/** 한 곳을 원래 블록으로 되돌리는 변경을 tr에 싣는다. */
const restoreHunk = (tr: Transaction, hunk: ReviewHunk): Transaction =>
  hunk.removed.length > 0
    ? tr.replaceWith(hunk.from, hunk.to, hunk.removed)
    : tr.delete(hunk.from, hunk.to);

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    externalEditReview: {
      /** 바뀐 곳을 모두 되돌린다. */
      revertExternalEdit: () => ReturnType;
      /** 바뀐 곳 하나만 되돌린다(앞에서부터 0번). */
      revertExternalEditAt: (index: number) => ReturnType;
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
            // 뒤에서부터 되돌려야 앞쪽 자리가 밀리지 않는다.
            [...review.hunks]
              .reverse()
              .forEach((hunk) => restoreHunk(tr, hunk));
            clear(tr);
            review.onReverted?.();
          }
          return true;
        },
      revertExternalEditAt:
        (index: number) =>
        ({ state, tr, dispatch }) => {
          const review = reviewPluginKey.getState(state);
          const hunk = review?.hunks[index];
          if (!hunk) return false;
          if (dispatch) {
            restoreHunk(tr, hunk).setMeta(reviewPluginKey, {
              type: "reverted",
              index,
            } satisfies ReviewMeta);
            if (review?.hunks.length === 1) review.onReverted?.();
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
    const { editor } = this;

    /** 바뀐 곳 오른쪽 위에 뜨는 「이곳만 되돌리기」 단추 */
    const revertButton = (index: number, removedOnly: boolean) => () => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = removedOnly
        ? `${REVIEW_REVERT_CLASS} ${REVIEW_REMOVED_CLASS}`
        : REVIEW_REVERT_CLASS;
      button.contentEditable = "false";
      button.textContent = removedOnly ? i18n.t("editor:review.removed") : "↶";
      button.title = i18n.t("editor:review.revertHere");
      button.setAttribute("aria-label", i18n.t("editor:review.revertHere"));
      // 누를 때 편집기 선택이 풀리지 않게 한다.
      button.addEventListener("mousedown", (event) => event.preventDefault());
      button.addEventListener("click", (event) => {
        event.preventDefault();
        editor.commands.revertExternalEditAt(index);
      });
      return button;
    };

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
            if (!review) return null;
            const decorations: Decoration[] = [];
            review.hunks.forEach((hunk, index) => {
              decorations.push(
                Decoration.widget(
                  hunk.from,
                  revertButton(index, hunk.from === hunk.to),
                  { side: -1, key: `review-${index}-${review.hunks.length}` }
                )
              );
              state.doc.nodesBetween(hunk.from, hunk.to, (node, pos) => {
                if (pos >= hunk.from && pos + node.nodeSize <= hunk.to) {
                  decorations.push(
                    Decoration.node(pos, pos + node.nodeSize, {
                      class: REVIEW_CHANGED_CLASS,
                    })
                  );
                }
                return false;
              });
            });
            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});
