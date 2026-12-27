/** 스타일을 갈아입힐 때 주고받는 것. 스타일이 무엇인지는 앱(src/components/samples)만 안다. */

/** 같은 모양으로 이어진 글. size는 pt */
export type TWornRun = { text: string; size?: number; color?: string; bold?: boolean; italic?: boolean; font?: string };
export type TWornLine = { align: string; bullet: boolean; runs: TWornRun[] };
export type TWornCell = { lines: TWornLine[]; fill?: string };
/** 쪽에 놓인 것 하나. 자리는 너비 1280px 화면의 px */
export type TWornPart = {
  id: string;
  kind: "text" | "shape" | "table" | "other";
  x: number;
  y: number;
  w: number;
  h: number;
  /** 한 색으로 칠한 바탕 */
  fill?: string;
  lines?: TWornLine[];
  rows?: TWornCell[][];
  columns?: number[];
  /** 다시 그리면 사라지는 꾸밈(링크·밑줄·돌리기 같은 것)이 있다 */
  special?: boolean;
};
export type TWornPage = { bg?: string; parts: TWornPart[] };

/** 요소 하나의 색과 글꼴 바꾸기. 앞의 값 → 다음 값 */
export type TRepaint = { id: string; ink: Record<string, string>; fill: Record<string, string>; font: Record<string, string> };
/** 쪽 하나를 갈아입히는 법 */
export type TDress = {
  page: number;
  bg?: string;
  repaint: TRepaint[];
  /** 다시 그린 쪽. drop의 요소를 빼고 그 자리에 elements를 놓는다 */
  redraw?: { drop: string[]; elements: unknown[] };
};
