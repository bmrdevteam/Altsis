/**
 * 저장하기 전에, 사라질 공백을 줄바꿈 없는 공백(U+00A0)으로 바꾼 문서를 만든다.
 *
 * 마크다운과 HTML은 연속 공백을 하나로 줄이고 문단 앞뒤 공백을 버린다. 문단 앞 공백이
 * 네 칸이면 코드 블록으로 읽기까지 한다. 편집 화면에서는 쓴 대로 보이므로, 저장하고 다시
 * 열면 글이 달라진다. 줄바꿈 없는 공백은 어느 쪽에서도 줄어들지 않고 화면은 같다.
 *
 * 바꾸는 자리(글 블록 하나 기준):
 * - 줄 맨 앞 공백(블록 시작, 강제 줄바꿈 뒤)
 * - 줄 맨 끝 공백(블록 끝, 강제 줄바꿈 앞)
 * - 연속 공백에서 첫 칸을 뺀 나머지
 *
 * 바꾸지 않는 자리:
 * - 코드 블록과 인라인 코드(코드에 다른 글자를 섞지 않는다)
 * - 병합 토큰 `{{...}}` 안(토큰 이름이 달라지면 병합이 되지 않는다)
 */
import { Fragment, type Node as PMNode } from "@tiptap/pm/model";

export const NBSP = "\u00a0";

const TOKEN = /\{\{[^{}\n]*\}\}/g;

type Piece = { char: string; locked: boolean; lineBreak: boolean };

/** 한 글 블록의 글자를 줄 단위로 보고 바꿀 공백을 정한다. */
export const protectLineSpaces = (pieces: Piece[]): string[] => {
  const out = pieces.map((p) => p.char);
  const isSpace = (i: number) =>
    !pieces[i].lineBreak && !pieces[i].locked && pieces[i].char === " ";

  let lineStart = 0;
  const closeLine = (end: number) => {
    // 줄 앞
    let i = lineStart;
    while (i < end && isSpace(i)) {
      out[i] = NBSP;
      i += 1;
    }
    // 줄 끝
    let j = end - 1;
    while (j >= i && isSpace(j)) {
      out[j] = NBSP;
      j -= 1;
    }
    // 가운데 연속 공백: 첫 칸만 남긴다
    for (let k = i + 1; k <= j; k += 1) {
      if (isSpace(k) && pieces[k - 1].char === " " && !pieces[k - 1].lineBreak) {
        out[k] = NBSP;
      }
    }
  };

  pieces.forEach((piece, index) => {
    if (!piece.lineBreak) return;
    closeLine(index);
    lineStart = index + 1;
  });
  closeLine(pieces.length);
  return out;
};

const lockedMask = (text: string): boolean[] => {
  const mask = new Array<boolean>(text.length).fill(false);
  let match: RegExpExecArray | null;
  TOKEN.lastIndex = 0;
  while ((match = TOKEN.exec(text)) !== null) {
    for (let i = match.index; i < match.index + match[0].length; i += 1) {
      mask[i] = true;
    }
  }
  return mask;
};

const hasCodeMark = (node: PMNode) =>
  node.marks.some((mark) => mark.type.name === "code");

const protectTextblock = (block: PMNode): PMNode => {
  if (block.type.spec.code || !block.textContent.includes(" ")) return block;

  const pieces: Piece[] = [];
  block.forEach((child) => {
    if (child.isText && child.text) {
      const code = hasCodeMark(child);
      const mask = code ? null : lockedMask(child.text);
      Array.from({ length: child.text.length }).forEach((_, i) => {
        pieces.push({
          char: child.text!.charAt(i),
          locked: code || mask![i],
          lineBreak: false,
        });
      });
      return;
    }
    // 글자가 아닌 것(수식, 체크 칸)은 공백이 아닌 한 글자로 센다
    pieces.push({
      char: child.type.name === "hardBreak" ? "\n" : "\ufffc",
      locked: true,
      lineBreak: child.type.name === "hardBreak",
    });
  });

  const protectedChars = protectLineSpaces(pieces);
  let cursor = 0;
  let changed = false;
  const children: PMNode[] = [];
  block.forEach((child) => {
    if (!(child.isText && child.text)) {
      cursor += 1;
      children.push(child);
      return;
    }
    const next = protectedChars.slice(cursor, cursor + child.text.length).join("");
    cursor += child.text.length;
    if (next === child.text) {
      children.push(child);
      return;
    }
    changed = true;
    children.push(child.type.schema.text(next, child.marks));
  });
  return changed ? block.copy(Fragment.fromArray(children)) : block;
};

/** 문서 전체에 적용한다. 바뀐 곳이 없으면 같은 노드를 돌려준다. */
export const protectSpaces = (node: PMNode): PMNode => {
  if (node.isTextblock) return protectTextblock(node);
  if (node.isLeaf || node.childCount === 0) return node;
  let changed = false;
  const children: PMNode[] = [];
  node.forEach((child) => {
    const next = protectSpaces(child);
    if (next !== child) changed = true;
    children.push(next);
  });
  return changed ? node.copy(Fragment.fromArray(children)) : node;
};
