/** 발표에만 있는 스타일 하나의 짜임. 표지·머리·칸·번호를 저마다 그리고, 글을 놓는 일은 body.ts가 함께 한다. */
import type { TDeckLook } from "../../deckLooks";
import type { TSlidePage } from "../../types";
import type { TArea, TPageSpec, TRoom } from "../deckKit";
import { SANS, styleOf } from "../deckKit";
import { TPart, words } from "../deckShapes";

export type TCoverPage = Extract<TSlidePage, { kind: "cover" }>;
/** 큰 물음, 크게 보일 수, 마지막 쪽에 놓는 글 */
export type TSaid = { kicker: string; title: string; text: string };
/** 본문 쪽의 바탕: 제목을 놓고 남은 자리를 준다 */
export type TFaceStage = TPageSpec & { area: TArea };
/** 나란한 칸 하나. 칸의 바탕과 그 위에 쓰는 글의 색 */
export type TFaceCard = { parts: TPart[]; ink: string; dim: string; accent: string };
export type TSpot = [x: number, y: number];
type TBodyOf<Kind extends TSlidePage["kind"]> = (page: Extract<TSlidePage, { kind: Kind }>, look: TDeckLook, area: TArea) => TPart[];

export type TDeckFace = {
  cover: (page: TCoverPage, look: TDeckLook) => TPageSpec;
  statement: (said: TSaid, look: TDeckLook, room: TRoom) => TPageSpec;
  stage: (look: TDeckLook, title: string, page: number, room: TRoom) => TFaceStage;
  card: (look: TDeckLook, area: TArea, at: number, use: "points" | "figures" | "compare") => TFaceCard;
  /** 번호표. 지름 BADGE의 자리에 놓는다. x, y는 가운데 */
  badge: (look: TDeckLook, spot: TSpot, at: number) => TPart[];
  /** 줄로 쌓는 목록에서 줄마다 까는 바탕이나 위의 줄 */
  row: (look: TDeckLook, area: TArea, at: number) => TPart[];
  /** 순서를 잇는 길. 번호표들의 가운데를 받는다 */
  trail: (look: TDeckLook, spots: TSpot[]) => TPart[];
  /** 바탕의 무늬가 글을 지나면 순서 아래에 까는 종이 */
  mat?: (look: TDeckLook, area: TArea) => TPart[];
  /** 순서의 번호표가 내려앉는 깊이(px). 없으면 나란하다 */
  dip?: (at: number) => number;
  /** 표의 머리 줄, 표 아래에 까는 종이. 표의 자리를 받는다 */
  head: (look: TDeckLook) => { fill: string; color: string };
  under: (look: TDeckLook, area: TArea) => TPart[];
  /** 함께 쓰는 짜임이 어울리지 않는 갈래는 스스로 그린다 */
  bodies?: { [Kind in "agenda" | "points" | "steps" | "figures" | "compare"]?: TBodyOf<Kind> };
};

export const BADGE = 52;
/** 한 문장만 놓는 쪽의 제목 크기. 수나 낱말 하나면 크게, 줄이 길면 조금 작게 쓴다 */
export const saidSize = (title: string, size: number) => {
  if (title.length <= 7) return 88;
  return title.split("\n").some((line) => line.length > 14) ? Math.round(size * 0.85) : size;
};

/** 번호표의 수 */
export const digit = (look: TDeckLook, [x, y]: TSpot, at: number, color: string, size = 20): TPart =>
  words(String(at + 1), x - BADGE / 2, y - BADGE / 2, BADGE, BADGE, styleOf(look).title(size, color, { font: SANS, align: "center", valign: "middle", spacing: 100 }));
/** 쪽 번호 */
export const pageNumber = (look: TDeckLook, text: string, x: number, y: number, color: string, align: "left" | "center" | "right" = "right"): TPart =>
  words(text, x, y, 72, 32, styleOf(look).text(18, color, { align, valign: "middle", bold: true, spacing: 100 }));
