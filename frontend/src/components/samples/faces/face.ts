/**
 * 홈페이지에만 있는 스타일의 꼴. 색이 아니라 화면의 짜임(메뉴의 자리, 구역이 나뉘는 법, 첫머리의 그림)이 저마다 다르다.
 * 문서·시트에는 옮길 수 없는 짜임이라 looks.ts에 두지 않는다. 같은 이름의 발표 스타일은 deckLooks.ts에 따로 있다. 뼈대(HTML)는 render/site.ts가 모두 같게 그린다.
 */
export type TFace<Id extends string = string> = {
  id: Id;
  /** 편집기의 「대표 색」. 바탕 위의 글자로도 읽힌다 */
  main: string;
  /** siteCss.ts의 뼈대가 쓰는 색 */
  colors: Record<"paper" | "soft" | "line" | "ink" | "dim" | "deep" | "on" | "spark" | "photo", string>;
  /** 불러올 구글 글꼴, 제목 글꼴, 본문 글꼴 */
  fonts: string;
  title: string;
  text: string;
  weight: number;
  corner: string;
  round: string;
  css: string;
  /** 휴대폰처럼 좁은 화면 */
  narrow: string;
  /** 첫머리의 그림(svg.art) */
  art: string;
  /** 고르는 창의 작은 그림(160×90) */
  thumb: string;
};

export const SANS = 'Pretendard, "Noto Sans KR", system-ui, sans-serif';
export const SANS_FONT = "Noto+Sans+KR:wght@400;700;900";

export const svgArt = (w: number, h: number, body: string, fit = "xMidYMid meet") =>
  `<svg class="art" viewBox="0 0 ${w} ${h}" preserveAspectRatio="${fit}" aria-hidden="true">${body}</svg>`;
export const svgThumb = (body: string) => `<svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;
/** CSS의 바탕 그림으로 쓰는 SVG */
export const svgUrl = (w: number, h: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`)}")`;
export const box = (x: number, y: number, w: number, h: number, fill: string, more = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
