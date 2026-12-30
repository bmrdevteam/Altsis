/** 발표의 짜임을 그릴 때 함께 쓰는 것: 글꼴, 자리 나누기, 줄과 표. 스타일의 색과 그림은 부르는 쪽이 정한다. */
import type { TDeckLook } from "../deckLooks";
import { PAGE, TPart, TWords } from "./deckShapes";

/** 학교 컴퓨터의 파워포인트에 늘 있는 글꼴과, 앱에 있는 명조. 명조가 없는 곳에서는 기본 글꼴로 보인다. */
export const SANS = "맑은 고딕";
export const SERIF = "Noto Serif KR";

export type TArea = { x: number; y: number; w: number; h: number };
/** 글이 쓰는 쪽의 크기. 오른쪽에 그림을 두면 좁다 */
export type TRoom = typeof PAGE;
export type TPageSpec = { background: string; elements: TPart[] };

export const styleOf = (look: TDeckLook) => ({
  title: (size: number, color: string, rest: Partial<TWords> = {}): TWords => ({ size, color, font: look.serif ? SERIF : SANS, bold: look.frame !== "air", ...rest }),
  text: (size: number, color: string, rest: Partial<TWords> = {}): TWords => ({ size, color, font: SANS, spacing: 130, ...rest }),
});

/** 쪽 번호로 적는 두 자리 수 */
export const twoDigits = (value: number) => String(value).padStart(2, "0");

/** 자리를 가로로 나눈 칸들 */
export const split = ({ x, y, w, h }: TArea, count: number, gap = 24): TArea[] => {
  const width = (w - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => ({ x: x + i * (width + gap), y, w: width, h }));
};
/** 자리를 세로로 나눈 줄들 */
export const stack = ({ x, y, w, h }: TArea, count: number, gap = 0): TArea[] => {
  const height = (h - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => ({ x, y: y + i * (height + gap), w, h: height }));
};

/** 줄의 제목이 쓰는 너비. 옆의 설명과 틈을 둔다 */
export const ROW_TITLE = 252;

type TTableStyle = { head: { fill: string; color: string }; ink: string; accent: string; rule: string; /** 첫 칸의 너비(전체의 몫) */ first: number };

export const tableOf = (rows: string[][], area: TArea, { head, ink, accent, rule, first: share }: TTableStyle): TPart => {
  const height = Math.min(area.h, rows.length * 82);
  const first = area.w * share;
  const count = rows[0].length;
  // 세 칸이면 긴 글이 오는 가운데를 넓힌다
  const last = count === 3 ? area.w * 0.27 : (area.w - first) / (count - 1);
  const rest = count === 3 ? area.w - first - last : last;
  return {
    type: "table",
    ...area,
    h: height,
    colWidths: rows[0].map((_, i) => (!i ? first : i === count - 1 ? last : rest)),
    rowHeights: rows.map(() => height / rows.length),
    sizePt: 19,
    font: SANS,
    color: ink,
    padX: 18,
    header: { ...head, bold: true, sizePt: 18 },
    rule: { color: rule, widthPt: 1 },
    rows: rows.map((row, r) => row.map((text, c) => (c || !r ? text : { text, bold: true, color: accent }))),
  };
};
