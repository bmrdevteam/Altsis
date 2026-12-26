import { ElementFingerprint } from "./ieum/inspectorProtocol";

/** 도구 줄이 보는 것: 고른 요소와 되돌리기 */
export type TSitePick = ElementFingerprint & {
  /** 함께 고른 요소 수 */
  count: number;
  /** 사진이거나 사진을 넣을 자리 */
  photo: boolean;
  link: string;
};

export type TSiteState = {
  pick: TSitePick | null;
  /** 요소 안에서 낱말을 골랐는가: 글자 모양이 그 낱말에만 들어간다 */
  words: boolean;
  /** 끌어 옮기거나 크기를 바꾸는 중 */
  dragging: boolean;
  /** 대표 색 */
  color: string;
  canUndo: boolean;
  canRedo: boolean;
};

export type TStyles = Record<string, string | null>;

/** 사진이거나, 사진이 들어갈 자리(새 사진 칸)인가 */
export const isPhoto = ({ tag, className }: Pick<ElementFingerprint, "tag" | "className">): boolean =>
  tag === "img" || /(?:^|\s)photo(?:\s|$)/.test(className);
