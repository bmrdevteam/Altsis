/**
 * 브라우저의 입력 칸(contentEditable)에서 글 읽기. 브라우저는 Enter로 나눈 줄을 `<div>`로, Shift+Enter를 `<br>`이나 줄바꿈 글자로 남긴다.
 * textContent로 읽으면 이 줄이 모두 이어 붙는다.
 */
import type { DataTextElement } from "../types";

type Piece = { text: string } | { data: string } | { br: true };

const LINE_TAGS = new Set(["DIV", "P", "LI"]);

const isLine = (node: Node | null) => !!node && LINE_TAGS.has(node.nodeName);
const isBlankLine = (node: Node) => node.childNodes.length === 1 && node.firstChild?.nodeName === "BR";

const piecesOf = (root: Node): Piece[] => {
  const pieces: Piece[] = [];
  const walk = (parent: Node) =>
    parent.childNodes.forEach((node) => {
      if (node.nodeName === "BR") {
        pieces.push({ br: true });
        return;
      }
      if (node.nodeType === Node.TEXT_NODE && !node.textContent) return;
      // 줄 요소는 앞에 무엇이 있으면 새 줄에서 시작하고, 줄 요소 뒤에 오는 것도 새 줄이다.
      if (node.previousSibling && (isLine(node) || isLine(node.previousSibling))) pieces.push({ br: true });
      if (node.nodeType === Node.TEXT_NODE) pieces.push({ text: node.textContent ?? "" });
      else if (node.nodeName === "DATA") pieces.push({ data: (node as HTMLElement).dataset.location ?? "" });
      // 「데이터 연결」 창은 빈칸 하나뿐인 조각이 지워지지 않게 <span>&nbsp;</span>로 그린다.
      else if (node.nodeName === "SPAN" && node.textContent === "\u00a0") pieces.push({ text: " " });
      else if (!(isLine(node) && isBlankLine(node))) walk(node);
    });
  walk(root);
  return pieces;
};

/** 입력 칸의 글. 줄은 줄바꿈 글자로 나눈다. 브라우저가 커서 자리로 남기는 맨 끝의 줄바꿈 하나는 뺀다. */
export const readEditableText = (root: Node): string =>
  piecesOf(root)
    .map((piece) => ("text" in piece ? piece.text : "br" in piece ? "\n" : ""))
    .join("")
    .replace(/\n$/, "");

/** 「데이터 연결」 창의 글 칸을 저장 조각으로 */
export const readDataPieces = (root: Node): DataTextElement[] =>
  piecesOf(root).map((piece) => {
    if ("data" in piece) return { tag: "DATA", location: piece.data };
    if ("br" in piece) return { tag: "BR" };
    return piece.text;
  });

/** 커서 바로 앞(back)이나 뒤(forward)에 붙은 데이터 표시. 없으면 null. */
export const dataTagBeside = (range: Range, side: "back" | "forward"): HTMLElement | null => {
  if (!range.collapsed) return null;
  const { startContainer: node, startOffset: offset } = range;
  let beside: Node | null | undefined;
  if (node.nodeType === Node.TEXT_NODE) {
    const atEdge = side === "back" ? offset === 0 : offset === (node.textContent?.length ?? 0);
    beside = atEdge ? (side === "back" ? node.previousSibling : node.nextSibling) : null;
  } else {
    beside = node.childNodes[side === "back" ? offset - 1 : offset];
  }
  return beside?.nodeName === "DATA" ? (beside as HTMLElement) : null;
};
