/**
 * 편집 중인 문서의 본문만 인쇄한다(브라우저 인쇄 창에서 PDF로 저장할 수 있다).
 *
 * 편집 화면의 DOM을 그대로 옮기면 편집기가 흔들리므로 사본을 만들어 인쇄한다.
 * 사본에서는 편집할 때만 보이는 것(찾기 표시, 선택 표시, 크기 손잡이, 빈 칸 안내)을 걷어 낸다.
 */
import { printArea } from "utils/printArea";
import { pageSetupIn, printPageCss } from "utils/pageSetup";
import {
  FIND_CURRENT_CLASS,
  FIND_MATCH_CLASS,
} from "./extensions/findReplace";
import { PAGE_GAP_ATTR } from "./extensions/pageFlow";

/** 편집할 때만 있는 요소 */
const EDIT_ONLY_SELECTOR = [
  ".ProseMirror-gapcursor",
  ".ProseMirror-separator",
  ".image-resize-handle",
  ".column-resize-handle",
  "[data-link-hover-preview]",
  `[${PAGE_GAP_ATTR}]`,
].join(",");

/** 편집할 때만 붙는 표시 */
const EDIT_ONLY_CLASSES = [
  FIND_MATCH_CLASS,
  FIND_CURRENT_CLASS,
  "ProseMirror-selectednode",
  "ProseMirror-focused",
  "selectedCell",
  "is-empty",
  "is-editor-empty",
];

const EDIT_ONLY_ATTRIBUTES = ["contenteditable", "spellcheck", "data-placeholder", "tabindex"];

/** 본문(.ProseMirror) 사본에서 편집용 흔적을 걷은 것. 원본은 건드리지 않는다. */
export const buildPrintClone = (source: HTMLElement): HTMLElement => {
  const clone = source.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(EDIT_ONLY_SELECTOR).forEach((el) => el.remove());
  [clone, ...Array.from(clone.querySelectorAll<HTMLElement>("*"))].forEach((el) => {
    EDIT_ONLY_CLASSES.forEach((name) => el.classList.remove(name));
    EDIT_ONLY_ATTRIBUTES.forEach((name) => el.removeAttribute(name));
  });
  return clone;
};

type PrintOptions = {
  /** PDF로 저장할 때 파일 이름이 되는 문서 제목 */
  title?: string;
  /** 편집 면과 같은 모양을 내는 바깥·안쪽 클래스(markdown.module.scss의 editor, tiptapContent). 바깥에는 화면에서 숨기는 클래스도 함께 준다. */
  frameClass: string;
  surfaceClass: string;
};

export const printEditorContent = (
  source: HTMLElement | null,
  { title, frameClass, surfaceClass }: PrintOptions
): void => {
  if (!source) return;
  const frame = document.createElement("div");
  frame.className = frameClass;
  const surface = document.createElement("div");
  surface.className = surfaceClass;
  surface.appendChild(buildPrintClone(source));
  frame.appendChild(surface);
  document.body.appendChild(frame);
  // 종이 규칙(@page)은 문서 전체에 걸리므로 인쇄하는 동안만 넣는다. 맨 뒤에 넣어 다른 화면의 종이 규칙보다 앞선다.
  const pageRule = document.createElement("style");
  pageRule.setAttribute("data-editor-print", "");
  pageRule.textContent = printPageCss(pageSetupIn(surface) ?? undefined);
  document.head.appendChild(pageRule);
  printArea(frame, {
    title,
    onComplete: () => {
      frame.remove();
      pageRule.remove();
    },
  });
};
