import { ElementFingerprint } from "./ieum/inspectorProtocol";
import { isFree } from "./freeMove";
import type { TSitePage } from "./sitePages";

/** 도구 줄이 보는 것: 고른 요소와 되돌리기 */
export type TSitePick = ElementFingerprint & {
  /** 함께 고른 요소 수 */
  count: number;
  /** 사진이거나 사진을 넣을 자리 */
  photo: boolean;
  link: string;
  /** 끌어서 제자리에서 옮긴 것인가 */
  free: boolean;
  /** 자를 수 있는 사진(문서에 담긴 것)의 주소. 아니면 "" */
  crop: string;
};

export type TSiteState = {
  pick: TSitePick | null;
  /** 요소 안에서 낱말을 골랐는가: 글자 모양이 그 낱말에만 들어간다 */
  words: boolean;
  /** 쪽들과 보이는 쪽. 한 쪽뿐이면 빈 배열과 null */
  pages: TSitePage[];
  page: string | null;
  /** 끌어 옮기거나 크기를 바꾸는 중 */
  dragging: boolean;
  /** 대표 색 */
  color: string;
  canUndo: boolean;
  canRedo: boolean;
};

/** 사진이거나, 사진이 들어갈 자리(새 사진 칸)인가 */
export const isPhoto = ({ tag, className }: Pick<ElementFingerprint, "tag" | "className">): boolean =>
  tag === "img" || /(?:^|\s)photo(?:\s|$)/.test(className);

/** 고른 요소를 도구 줄이 보는 모양으로 */
export const pickState = (pick: ElementFingerprint, element: Element | null, count: number): TSitePick => {
  const src = (pick.tag === "img" && element?.getAttribute("src")) || "";
  return {
    ...pick,
    count,
    photo: isPhoto(pick),
    link: element?.closest("a")?.getAttribute("href") ?? "",
    free: isFree(element),
    crop: /^(?:blob|data):/.test(src) ? src : "",
  };
};

export type TStyles = Record<string, string | null>;
