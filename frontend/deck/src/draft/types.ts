/** Alter가 쓴 발표 초안. 서버 services/aiDrafts/skills/deck이 짓고, 화면이 쪽으로 만든다. */
export const DRAFT_LAYOUTS = ["cover", "ask", "list", "points", "steps", "compare", "table", "big", "end"] as const;
export type TDraftLayout = (typeof DRAFT_LAYOUTS)[number];
export type TDraftItem = { h: string; t?: string };

/** 색(#rrggbb). 서로 읽히는 짝인지는 서버가 본다. */
export type TDraftLook = {
  /** 바탕과 그 위의 글 */
  bg: string;
  ink: string;
  /** 짙은 바탕과 그 위의 글 */
  deep: string;
  on: string;
  /** 옅은 칸 */
  soft: string;
  accent: string;
};

export type TDraftPage = {
  layout: TDraftLayout;
  title: string;
  sub?: string;
  num?: string;
  items?: TDraftItem[];
  sides?: { h: string; items: TDraftItem[] }[];
  /** 첫 줄이 머리 */
  rows?: string[][];
  /** 찾은 그림의 번호 */
  picture?: string;
  /** 「자유」에서 AI가 그린 쪽 사양. 그대로 놓을 수 없으면 layout으로 만든다. */
  spec?: unknown;
  /** 앱이 그린 쪽(견본). 자리를 다시 보지 않고 그린 대로 놓는다 */
  own?: boolean;
};

export type TDeckDraft = { look: TDraftLook; pages: TDraftPage[] };
/** 그림 번호 → 받은 그림. 받지 못한 그림은 없다. */
export type TDraftPictures = ReadonlyMap<string, { bytes: Uint8Array; ext: string; width: number; height: number }>;
