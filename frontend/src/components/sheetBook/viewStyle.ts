import type { CSSProperties } from "react";
import { CELL_TYPE, styleOf, TBook, TBookCell, TBookLine, TConditionStyle, WRAP } from "./book";

/** 엔진의 테두리 번호 → CSS. 1 가는 줄, 2~6 점선·쇄선, 7 겹줄, 8 이상 굵은 줄 */
const line = (edge: TBookLine | null | undefined): string | undefined => {
  if (!edge?.s) return undefined;
  const kind = edge.s === 7 ? "3px double" : edge.s >= 8 ? "2px solid" : edge.s === 1 ? "1px solid" : "1px dashed";
  return `${kind} ${edge.cl?.rgb || "currentColor"}`;
};

const brightness = (color: string): number | null => {
  const parts = color.startsWith("#")
    ? [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
    : (color.match(/\d+/g) || []).slice(0, 3).map(Number);
  return parts.length === 3 && !parts.some(isNaN) ? (parts[0] * 299 + parts[1] * 587 + parts[2] * 114) / 1000 : null;
};

const H = [undefined, "left", "center", "right"] as const;
const V = [undefined, "top", "middle", "bottom"] as const;

/** 칸의 서식을 화면 표에 입힐 모양. 어두운 화면에서 묻히는 글자색은 빼고, 바탕색이 있으면 읽히는 글자색을 고른다. extra는 조건에 맞아 덧입는 모양이다. */
export const viewStyle = (book: Pick<TBook, "styles">, cell: TBookCell | null | undefined, dark: boolean, extra?: TConditionStyle | null): CSSProperties => {
  const plain = styleOf(book, cell);
  const own = extra ? { ...plain, ...extra } : plain;
  const css: CSSProperties = {};
  if (cell?.t === CELL_TYPE.number) css.textAlign = "right";
  if (!own) return css;
  const back = own.bg?.rgb || null;
  const ink = own.cl?.rgb || null;
  const backLight = back ? brightness(back) : null;
  const inkLight = ink ? brightness(ink) : null;
  if (back) css.background = back;
  if (ink && (back || inkLight === null || (dark ? inkLight > 90 : inkLight < 200))) css.color = ink;
  else if (backLight !== null) css.color = backLight < 128 ? "white" : "black";
  if (own.bl) css.fontWeight = 700;
  if (own.it) css.fontStyle = "italic";
  const decoration = [own.ul?.s && "underline", own.st?.s && "line-through"].filter(Boolean).join(" ");
  if (decoration) css.textDecoration = decoration;
  if (own.fs) css.fontSize = `${own.fs}pt`;
  if (own.ht && H[own.ht]) css.textAlign = H[own.ht];
  if (own.vt && V[own.vt]) css.verticalAlign = V[own.vt];
  if (own.tb === WRAP) css.whiteSpace = "pre-wrap";
  const edges = { borderTop: line(own.bd?.t), borderRight: line(own.bd?.r), borderBottom: line(own.bd?.b), borderLeft: line(own.bd?.l) };
  return Object.assign(css, Object.fromEntries(Object.entries(edges).filter(([, value]) => value)));
};
