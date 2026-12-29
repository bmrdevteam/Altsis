/** 문서에서 개요(제목 목록)와 글자 수를 읽는 순수 함수. */
import type { Node as PMNode } from "@tiptap/pm/model";

export type OutlineItem = { level: number; text: string; pos: number };

/** 내용이 있는 제목만 모은다. pos는 제목 노드의 시작 자리다. */
export const collectHeadings = (doc: PMNode): OutlineItem[] => {
  const items: OutlineItem[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "heading") return !node.isTextblock;
    const text = node.textContent.trim();
    if (text) items.push({ level: Number(node.attrs.level) || 1, text, pos });
    return false;
  });
  return items;
};

/** 화면에 보이는 글자 수(공백 포함). 블록 사이 줄바꿈과 그림·수식은 세지 않는다. */
export const countCharacters = (doc: PMNode): number => {
  let count = 0;
  doc.descendants((node) => {
    if (node.isText) count += Array.from(node.text || "").length;
    return true;
  });
  return count;
};
