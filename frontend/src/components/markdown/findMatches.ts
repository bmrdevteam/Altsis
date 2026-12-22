/**
 * 문서에서 글자를 찾는 순수 함수. 편집기를 띄우지 않고 시험할 수 있게 플러그인과 나눈다.
 *
 * 글 블록(문단·제목·칸 안 문단) 하나 안에서만 찾는다. 서식 경계(굵게와 보통 글자 사이)는 넘고,
 * 블록 경계와 강제 줄바꿈은 넘지 않는다. 수식·체크 칸 같은 글자 아닌 것은 한 자리로 세어 건너뛴다.
 */
import type { Node as PMNode } from "@tiptap/pm/model";

export type FindMatch = { from: number; to: number };

export const MAX_FIND_MATCHES = 1000;

/** 글자가 아닌 인라인 노드 자리. 찾는 말에 들어올 수 없는 글자다. */
const LEAF = "\ufffc";

/** 대소문자를 가리지 않고 견줄 글. 소문자로 바꿔 길이가 달라지는 글은 그대로 둔다(자리 계산을 지킨다). */
const foldCase = (text: string): string => {
  const lower = text.toLowerCase();
  return lower.length === text.length ? lower : text;
};

const blockText = (block: PMNode): string => {
  let text = "";
  block.forEach((child) => {
    text += child.isText ? child.text || "" : LEAF;
  });
  return text;
};

export const findMatches = (doc: PMNode, query: string): FindMatch[] => {
  if (!query) return [];
  const needle = foldCase(query);
  const matches: FindMatch[] = [];

  doc.descendants((node, pos) => {
    if (matches.length >= MAX_FIND_MATCHES) return false;
    if (!node.isTextblock) return true;
    const haystack = foldCase(blockText(node));
    let index = haystack.indexOf(needle);
    while (index !== -1 && matches.length < MAX_FIND_MATCHES) {
      // 블록 안 자리 = 블록 시작(pos) + 여는 토큰 1 + 글자 위치
      matches.push({ from: pos + 1 + index, to: pos + 1 + index + needle.length });
      index = haystack.indexOf(needle, index + needle.length);
    }
    return false;
  });
  return matches;
};

/** 커서(pos) 뒤의 첫 결과. 없으면 처음으로 돌아간다. 결과가 없으면 -1. */
export const matchIndexFrom = (matches: FindMatch[], pos: number): number => {
  if (matches.length === 0) return -1;
  const next = matches.findIndex((match) => match.from >= pos);
  return next === -1 ? 0 : next;
};

/** 순환하는 앞·뒤 이동. */
export const stepMatchIndex = (
  index: number,
  total: number,
  delta: 1 | -1
): number => {
  if (total === 0) return -1;
  if (index < 0) return delta === 1 ? 0 : total - 1;
  return (index + delta + total) % total;
};
