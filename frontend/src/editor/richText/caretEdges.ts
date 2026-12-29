/**
 * 글 칸 안에서 커서가 어느 가장자리에 있는지 본다. 표가 방향키로 옆·위아래 칸으로 넘어갈지 정할 때 쓴다.
 *
 * 글 칸 전체를 기준으로 본다. 글자 조각(text node) 하나만 보면 서식이 바뀌는 자리마다
 * 「글의 끝」으로 잘못 알고, 줄을 보지 않으면 여러 줄 칸에서 줄을 옮길 수 없다.
 */
export type CaretEdges = {
  /** 글 칸 맨 앞 */
  atStart: boolean;
  /** 글 칸 맨 끝 */
  atEnd: boolean;
  /** 첫 줄 */
  onFirstLine: boolean;
  /** 마지막 줄 */
  onLastLine: boolean;
};

const BLOCKS = "p, div, li, h1, h2, h3, h4, h5, h6";

/** 화면 줄 비교에서 봐주는 오차(px) */
const LINE_SLACK = 3;

const isLineBreak = (br: Element, ignoreTrailing: boolean): boolean => {
  // 빈 줄을 세우려고 편집기·브라우저가 넣는 <br>은 줄바꿈이 아니다.
  if (br.classList.contains("ProseMirror-trailingBreak")) return false;
  if (ignoreTrailing && !br.nextSibling) return false;
  return true;
};

/** 조각 안에 줄이 몇 번 바뀌는지 센다(블록 경계 + 줄바꿈). */
const lineBreaksIn = (
  fragment: DocumentFragment,
  ignoreTrailing: boolean
): number => {
  const blocks = fragment.querySelectorAll(BLOCKS).length;
  const breaks = Array.from(fragment.querySelectorAll("br")).filter((br) =>
    isLineBreak(br, ignoreTrailing)
  ).length;
  // 커서가 든 블록 하나는 조각에 걸쳐 들어온다. 그 하나는 줄바꿈이 아니다.
  return Math.max(0, blocks - 1) + breaks;
};

/** 줄이 화면에서 접힌 경우까지 보려고 커서와 글의 화면 위치를 견준다. 알 수 없으면 null. */
const visualLines = (
  root: HTMLElement,
  caret: Range
): { first: boolean; last: boolean } | null => {
  if (typeof caret.getClientRects !== "function") return null;
  const caretRect = caret.getClientRects()[0];
  if (!caretRect || caretRect.height === 0) return null;
  const all = document.createRange();
  all.selectNodeContents(root);
  const rects = Array.from(all.getClientRects()).filter((r) => r.height > 0);
  if (rects.length === 0) return null;
  const top = Math.min(...rects.map((r) => r.top));
  const bottom = Math.max(...rects.map((r) => r.bottom));
  return {
    first: caretRect.top <= top + LINE_SLACK,
    last: caretRect.bottom >= bottom - LINE_SLACK,
  };
};

/**
 * @returns 고른 범위가 있거나 커서가 글 칸 밖이면 null
 */
export const caretEdges = (
  root: HTMLElement,
  selection: Selection | null
): CaretEdges | null => {
  if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) {
    return null;
  }
  const caret = selection.getRangeAt(0);
  if (!root.contains(caret.startContainer)) return null;

  const before = document.createRange();
  before.selectNodeContents(root);
  before.setEnd(caret.startContainer, caret.startOffset);
  const after = document.createRange();
  after.selectNodeContents(root);
  after.setStart(caret.startContainer, caret.startOffset);

  const linesBefore = lineBreaksIn(before.cloneContents(), false);
  const linesAfter = lineBreaksIn(after.cloneContents(), true);
  const visual = visualLines(root, caret);

  return {
    atStart: linesBefore === 0 && before.toString().length === 0,
    atEnd: linesAfter === 0 && after.toString().length === 0,
    onFirstLine: linesBefore === 0 && (visual ? visual.first : true),
    onLastLine: linesAfter === 0 && (visual ? visual.last : true),
  };
};

/** 키를 누른 곳이 든 글 칸. 글 칸이 아니면(선택·체크 칸 등) null */
export const editableRootOf = (
  target: EventTarget | null
): HTMLElement | null =>
  target instanceof Element
    ? (target.closest('[contenteditable="true"]') as HTMLElement | null)
    : null;
