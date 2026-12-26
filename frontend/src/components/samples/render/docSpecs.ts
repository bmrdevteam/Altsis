/**
 * 문서의 표와 제목에 스타일이 정하는 것: 칸의 바탕·줄·여백과 글자색, 제목의 표시.
 * 그릴 때(doc.ts)와 이미 쓴 문서를 갈아입힐 때(docDress.ts)가 같은 표를 본다.
 */
import type { TLook } from "../looks";
import type { TCell, TRun } from "./docHtml";

type TEdge = NonNullable<TCell["edge"]>;
export type TCellSpec = { back: string; edge?: TEdge; pad: number; color?: string };
export type TTableKind = "facts" | "table" | "note" | "cards" | "slip";
type TPlace = { row: number; col: number; rows: number };

type TTableStyle = { head: { back: string; color: string }; edge: TEdge; cell: string; zebra?: string; label: { back: string; color: string } };

/** 표의 모양: 줄로 나누거나, 흰 틈으로 떨어뜨린 옅은 칸이거나, 굵은 격자다 */
const tableStyle = (look: TLook): TTableStyle => {
  const lined = { edge: [1, look.line] as const, cell: look.paper };
  switch (look.frame) {
    case "block":
      return { ...lined, head: { back: look.deep, color: look.on }, zebra: look.soft, label: { back: look.soft, color: look.deep } };
    case "band":
      return { ...lined, head: { back: look.main, color: look.on }, label: { back: look.soft, color: look.deep } };
    case "air":
      return { edge: [3, look.paper], cell: look.soft, head: { back: look.paper, color: look.main }, label: { back: look.paper, color: look.main } };
    case "round":
      return { edge: [3, look.paper], cell: look.soft, head: { back: look.spark, color: look.ink }, label: { back: look.deep, color: look.ink } };
    case "grid":
      return { ...lined, head: { back: look.ink, color: look.on }, label: { back: look.soft, color: look.ink } };
    default:
      return { ...lined, head: { back: "#e4e4e4", color: look.ink }, label: { back: look.soft, color: look.ink } };
  }
};

const isBare = ({ frame }: TLook) => frame === "grid" || frame === "rule";
const isFilled = ({ frame }: TLook) => frame === "block" || frame === "band";

const CELLS: Record<TTableKind, (look: TLook, place: TPlace) => TCellSpec> = {
  facts: (look, { col }) => {
    const { edge, cell, label } = tableStyle(look);
    return col ? { back: cell, edge, pad: 9 } : { ...label, edge, pad: 9 };
  },
  table: (look, { row }) => {
    const { edge, cell, head, zebra } = tableStyle(look);
    return row ? { back: zebra && row % 2 === 0 ? zebra : cell, edge, pad: 8 } : { ...head, edge, pad: 8 };
  },
  note: (look) => ({ back: isBare(look) ? look.paper : look.soft, edge: isBare(look) ? [2, look.ink] : undefined, pad: 16, color: look.main }),
  // 나란한 칸. 사이의 흰 틈은 칸의 흰 테두리다
  cards: (look, { row, col }) => {
    const edge: TEdge = look.frame === "grid" ? [1, look.ink] : look.frame === "rule" ? [1, look.line] : [3, look.paper];
    if (row) return { back: isBare(look) ? look.paper : look.soft, edge, pad: 11 };
    const back = look.frame === "band" ? look.art[col % 2] : look.deep;
    return { back: isFilled(look) ? back : look.soft, edge, pad: 11, color: isFilled(look) ? look.on : look.main };
  },
  // 잘라서 내는 회신서. 흑백으로 뽑아도 칸이 또렷하게 줄을 둔다
  slip: (look, { row, col, rows }) => {
    const edge: TEdge = [1, look.frame === "grid" ? look.ink : look.dim];
    if (row === rows - 1) return { back: look.paper, edge, pad: 14 };
    return col ? { back: look.paper, edge, pad: 9 } : { back: look.soft, edge, pad: 9, color: look.ink };
  },
};
export const cellSpec = (look: TLook, kind: TTableKind, place: TPlace): TCellSpec => CELLS[kind](look, place);

/** 제목 글자의 꾸밈 */
export const headingWords = (look: TLook): TRun & { color: string; size: number } => {
  const size = look.frame === "grid" ? 24 : look.frame === "air" ? 20 : 19;
  const color = isFilled(look) ? look.deep : look.frame === "air" ? look.main : look.ink;
  return { size, color, serif: look.serif, bold: look.frame !== "air" };
};

/** 제목 앞의 표시. 차례(order)는 번호를 다는 스타일만 쓴다 */
export const headingMark = (look: TLook, order: number): (TRun & { text: string })[] => {
  switch (look.frame) {
    case "block":
      return [{ text: `${order}`, size: 19, color: look.spark, bold: true }];
    case "band":
      return [0, 1].map((i) => ({ text: "■", size: 12, color: look.art[i] }));
    case "round":
      return [{ text: "●", size: 13, color: look.spark }];
    case "grid":
      return [{ text: String(order).padStart(2, "0"), size: 24, color: look.main, bold: true }];
    default:
      return [];
  }
};

/** 회신서의 제목과 맨 끝 보내는 곳의 꾸밈 */
export const signWords = (look: TLook): TRun & { color: string } => ({ size: 22, color: look.frame === "round" ? look.main : look.ink, serif: look.serif, bold: true });
