import { BULLET_HANG_EMU, NUMBER_ROOM } from "@genoffice/pptx-engine";
import { applyFontSizeStep } from "@genoffice/pptx-ops/font-size";
import { emuToPx, formatAutoNum } from "@genoffice/pptx-render";
import { AutoNumCounter } from "ieum/packages/pptx-render/src/text-layout.ts";
import { displayFontFamily } from "ieum/apps/slides/src/renderer/konva-adapter.ts";
import {
  applySelectionParagraphFormat,
  firstFontFamily,
  liveAlign,
  releaseFragmentsAtEdit,
  saveEditSelection,
} from "ieum/apps/slides/src/renderer/TextEditOverlay.tsx";
import type { TAlign } from "./pick";

/** 고른 글자가 없을 때 앞으로 칠 글의 모양을 담아 두는, 보이지 않는 글자. 파일에는 넣지 않는다(tidy). */
const HOLDER = "\u200b";
const HOLDERS = /\u200b/g;

/** 치고 있는 글 칸의 모습. 아직 파일에 넣지 않은 것까지 */
export type TTyping = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  font?: string;
  size?: number;
  color?: string;
  align?: TAlign;
  bullet: boolean;
  numbered: boolean;
};

export const editorOf = () => document.querySelector<HTMLElement>(".slide-text-editor");
const normOf = (editor: HTMLElement) => Number(editor.dataset.norm) || 1;
const blocksOf = (editor: HTMLElement) => Array.from(editor.children).filter((el): el is HTMLElement => el.tagName === "DIV");
const kindOf = ({ dataset }: HTMLElement) => dataset.bullet ?? dataset.hadBullet ?? "none";
const written = (node: Node) => (node.textContent ?? "").replace(HOLDERS, "");

/** 글 칸 안의 고른 자리. 초점이 도구로 가 있으면 없을 수 있다. */
const rangeIn = (editor: HTMLElement): Range | null => {
  const selection = window.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  return range && editor.contains(range.startContainer) ? range : null;
};
/** 줄이나 글 칸의 바깥을 가리키는 자리를 그 안의 글자(빈 줄이면 줄바꿈 앞)까지 내려 준다 */
const settledAt = (container: Node, start: number): { node: Node; offset: number; element: HTMLElement } => {
  let [node, offset] = [container, start];
  while (node.firstChild) {
    const isEnd = offset >= node.childNodes.length;
    const child: Node = isEnd ? node.lastChild! : node.childNodes[offset]!;
    if (child.nodeName === "BR") {
      offset = Math.min(offset, node.childNodes.length - 1);
      break;
    }
    node = child;
    offset = !isEnd ? 0 : node.nodeType === Node.TEXT_NODE ? (node.textContent ?? "").length : node.childNodes.length;
  }
  return { node, offset, element: (node.nodeType === Node.TEXT_NODE ? node.parentElement : node) as HTMLElement };
};
const elementAt = (editor: HTMLElement, range: Range | null = null) =>
  range ? settledAt(range.startContainer, range.startOffset).element : settledAt(editor, 0).element;
const hexOf = (color: string) => {
  const parts = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(color);
  return parts
    ? `#${parts
        .slice(1)
        .map((part) => Number(part).toString(16).padStart(2, "0"))
        .join("")}`.toUpperCase()
    : undefined;
};
/** 화면에는 대신할 글꼴까지 적혀 있다. 바꾸지 않은 글꼴이면 파일의 이름을 준다. */
const fontOf = (element: HTMLElement) => {
  const shown = firstFontFamily(getComputedStyle(element).fontFamily);
  const { font, displayFont } = element.closest<HTMLElement>("[data-display-font]")?.dataset ?? {};
  return font && displayFont?.toLowerCase() === shown.toLowerCase() ? font : shown || undefined;
};
const sizeOf = (element: HTMLElement, editor: HTMLElement) => {
  const px = parseFloat(getComputedStyle(element).fontSize);
  return px ? Math.round(((px * 72) / 96 / normOf(editor)) * 2) / 2 : undefined;
};

/** 도구 줄에 보일 지금 자리의 모양. 글 칸이 아직 열리지 않았으면 null */
export const readTyping = (): TTyping | null => {
  const editor = editorOf();
  if (!editor?.firstChild) return null;
  const range = rangeIn(editor);
  const element = elementAt(editor, range);
  const blocks = blocksOf(editor).filter((block) => !range || range.intersectsNode(block));
  const kinds = blocks.map(kindOf);
  const state = (command: string) => document.queryCommandState(command);
  return {
    bold: state("bold"),
    italic: state("italic"),
    underline: state("underline"),
    strike: state("strikeThrough"),
    font: fontOf(element),
    size: sizeOf(element, editor),
    color: hexOf(getComputedStyle(element).color),
    align: liveAlign() ?? undefined,
    bullet: kinds.some((kind) => kind !== "none"),
    numbered: kinds.includes("number"),
  };
};

/* ── 앞으로 칠 글의 모양 ── */

export type TAhead = { font?: string; color?: string; size?: (now: number) => number };

/** 도구가 가리키는 자리를 span 안으로 옮긴다 */
const enter = (span: HTMLElement) => {
  const text = span.firstChild?.nodeType === Node.TEXT_NODE ? span.firstChild : null;
  window.getSelection()?.collapse(text ?? span, text ? (text.textContent ?? "").length : 0);
  saveEditSelection();
};

/**
 * 고른 글자가 없으면 이제부터 칠 글의 모양을 정한다. 고른 글자가 있으면 하지 않고 false
 * 모양을 담은 자리를 글 속에 미리 두고 그 안에서 치게 한다. 치는 도중에 글자를 바꿔 끼우면 한글 조합이 깨진다.
 */
export const styleAhead = ({ font, color, size }: TAhead): boolean => {
  const editor = editorOf();
  const range = editor && rangeIn(editor);
  if (!editor || !range?.collapsed) return false;
  const { node, offset, element: here } = settledAt(range.startContainer, range.startOffset);
  const block = here.closest<HTMLElement>("[contenteditable] > div");
  const isInside = here !== editor && here !== block && !written(here);
  const now = sizeOf(here, editor);
  const span = isInside ? here : document.createElement("span");
  if (!isInside && block && !written(block)) {
    // 빈 줄은 줄바꿈 하나가 자리를 지킨다
    span.append(document.createElement("br"));
    block.replaceChildren(span);
  } else if (!isInside) {
    span.textContent = HOLDER;
    const at = document.createRange();
    at.setStart(node, offset);
    at.insertNode(span);
  }
  if (font) {
    span.style.fontFamily = displayFontFamily(font);
    Object.assign(span.dataset, { font, displayFont: firstFontFamily(displayFontFamily(font)) });
  }
  if (color) span.style.color = color;
  if (size && now) span.style.fontSize = `${(size(now) * 96 * normOf(editor)) / 72}px`;
  enter(span);
  // 너비를 못 박아 둔 글자 조각 안에 넣었으면 풀어 준다
  releaseFragmentsAtEdit(editor);
  return true;
};
export const stepAhead = (dir: 1 | -1) => styleAhead({ size: (now) => applyFontSizeStep(now, { dir, mode: "ladder" }) });

/** 빈 칸을 열면 모양을 담아 둔 자리에서 치기 시작한다 */
export const enterBlank = () => {
  const editor = editorOf();
  if (!editor?.firstChild || written(editor)) return;
  const seat = elementAt(editor);
  if (seat !== editor) enter(seat);
};

type TRun = { text: string };
type TParagraph = { runs: TRun[] };
/** 글 칸에서 읽은 글에서 자리만 지키던 글자를 뺀다 */
export const tidy = <T>(paragraphs: readonly T[]): T[] =>
  (paragraphs as readonly (T & TParagraph)[]).map((paragraph) => {
    if (!paragraph.runs.some(({ text }) => text.includes(HOLDER))) return paragraph;
    const runs = paragraph.runs.map((run) => ({ ...run, text: run.text.replace(HOLDERS, "") }));
    const kept = runs.filter(({ text }) => text);
    return { ...paragraph, runs: kept.length ? kept : runs.slice(0, 1) };
  });

/* ── 글머리 ── */

/** 줄이 늘고 줄면 번호를 다시 센다. 그리는 쪽과 같은 셈이라 칸을 나온 뒤와 같다. */
export const renumber = () => {
  const editor = editorOf();
  if (!editor) return;
  const counter = new AutoNumCounter();
  blocksOf(editor).forEach((block) => {
    const { level, bulletText, numType, hadNumType, startAt, hadStartAt } = block.dataset;
    const isNumber = kindOf(block) === "number";
    const scheme = numType ?? hadNumType;
    const start = startAt ?? hadStartAt;
    const bullet = isNumber
      ? { type: "number" as const, numType: scheme, ...(start && { startAt: Number(start) }) }
      : { type: "none" as const };
    // 아직 쓰지 않은 줄은 세지 않지만, 쓰면 나올 번호를 보인다
    const count = written(block) ? counter : Object.assign(new AutoNumCounter(), structuredClone({ ...counter }));
    const number = count.next({ runs: [], level: Number(level) || 0, bullet }, true);
    if (number !== undefined && bulletText !== undefined) block.dataset.bulletText = formatAutoNum(number, scheme);
  });
};

const pxOf = (style: CSSStyleDeclaration, name: string) => parseFloat(style.getPropertyValue(name)) || 0;
/** 글 칸을 열었을 때 그 줄의 왼쪽과 들여쓴 너비. 글머리를 켜고 끄는 동안 늘 여기서 다시 잰다. */
const baseOf = ({ dataset, style }: HTMLElement) => {
  dataset.bulletBase ??= [pxOf(style, "margin-left"), pxOf(style, "--bullet-hang") || Math.max(0, -pxOf(style, "text-indent"))].join();
  const [left = 0, hang = 0] = dataset.bulletBase.split(",").map(Number);
  return { left, hang };
};
/** 엔진(applyParagraphFormat)이 파일에 쓸 들여쓰기 그대로 치는 줄에도 놓는다 */
const placeBullet = (block: HTMLElement, norm: number) => {
  const { style, dataset } = block;
  const { left, hang } = baseOf(block);
  style.removeProperty("text-indent");
  if (dataset.bullet === "none") {
    style.removeProperty("margin-left");
    return;
  }
  if (dataset.bullet === "char" && !dataset.bulletChar) dataset.bulletText = "•";
  const size = parseFloat(getComputedStyle(elementAt(block)).fontSize) || 0;
  const room = dataset.bullet === "number" ? size * NUMBER_ROOM : 0;
  const width = Math.max(hang || emuToPx(BULLET_HANG_EMU, norm), room);
  style.marginLeft = `${hang ? left - hang + width : width * ((Number(dataset.level) || 0) + 1)}px`;
  style.setProperty("--bullet-w", `${width}px`);
  style.setProperty("--bullet-hang", `${width}px`);
};
/** 고른 줄의 글머리를 바꾼다 */
export const markBullet = (bullet: "char" | "number" | "none") => {
  const editor = editorOf();
  if (!editor) return;
  blocksOf(editor).forEach(baseOf);
  applySelectionParagraphFormat({ bullet });
  blocksOf(editor).forEach((block) => block.dataset.bullet && placeBullet(block, normOf(editor)));
  renumber();
};
