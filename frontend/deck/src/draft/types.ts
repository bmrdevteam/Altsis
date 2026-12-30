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
  /** 표지에만: 제목 위의 짧은 말과 맨 아래 한 줄. 스타일이 있을 때만 보인다 */
  kicker?: string;
  foot?: string;
  num?: string;
  items?: TDraftItem[];
  sides?: { h: string; items: TDraftItem[] }[];
  /** 첫 줄이 머리 */
  rows?: string[][];
  /** 발표자 메모. 쪽에는 보이지 않는다 */
  notes?: string;
  /** 찾은 그림의 번호 */
  picture?: string;
  /** 「자유」에서 AI가 그린 쪽 사양. 그대로 놓을 수 없으면 layout으로 만든다. */
  spec?: unknown;
  /** 앱이 그린 쪽(견본). 자리를 다시 보지 않고 그린 대로 놓는다 */
  own?: boolean;
};

/** 견본의 스타일로 그리는 법(화면의 components/samples/deckDraft.ts). 엔진은 스타일을 모르고, 그려 준 대로 놓는다. */
export type TDraftStyle = {
  /** at은 쪽의 자리(0부터). 쪽 번호로 적힌다 */
  draw: (page: TDraftPage, at: number) => { background: string; elements: Record<string, unknown>[] };
  /** 쪽 번호가 놓이는 자리. 쪽을 끼우거나 옮긴 뒤 번호를 다시 적는다 */
  numberAt?: { x: number; y: number }[];
};

/** edits가 있으면 열린 발표를 고친다. 그때 pages는 고치면서 새로 넣는 쪽들이다. */
export type TDeckDraft = { look: TDraftLook; pages: TDraftPage[]; edits?: TDeckEdits; style?: TDraftStyle };
/** 그림 번호 → 받은 그림. 받지 못한 그림은 없다. */
export type TDraftPictures = ReadonlyMap<string, { bytes: Uint8Array; ext: string; width: number; height: number }>;

/** Alter가 읽는 열린 발표. 서버 services/aiDrafts/skills/deck/view.js가 글로 바꿔 모델에 보인다. */
export type TDeckViewItem = {
  id: string;
  /** 들어 있는 묶음 */
  group?: string;
  /** shape은 글이 없는 도형 */
  kind: "text" | "shape" | "picture" | "table" | "other";
  /** 왼쪽, 위, 너비, 높이(가로 1280px 화면) */
  box: [number, number, number, number];
  /** 문단마다 한 줄. 비어 있는 제목·본문 자리는 [] */
  lines?: string[];
  /** 글자 크기(pt)와 색. 섞여 있으면 없다. */
  size?: number;
  color?: string;
  fill?: string;
  rows?: string[][];
};
/** notes는 적어 둔 발표자 메모 */
export type TDeckViewPage = { id: string; bg?: string; notes?: string; items: TDeckViewItem[] };
export type TDeckView = {
  /** 이 발표를 연 번호. 다시 열면 요소의 번호가 달라지므로, 다른 번호로 온 고침은 하지 않는다. */
  key: string;
  /** 보고 있는 쪽(0부터) */
  page: number;
  /** 앞서 넣은 초안의 색 */
  look?: TDraftLook;
  pages: TDeckViewPage[];
};

type TOfItem = { page: string; item: string; group?: string };
/** 있는 쪽을 고치는 일. 쪽과 요소는 읽을 때의 번호로 가리킨다. */
export type TDeckEdit =
  | ({ op: "text"; lines: string[] } & TOfItem)
  | ({ op: "rows"; rows: string[][] } & TOfItem)
  | ({ op: "style"; size?: number; color?: string; bold?: boolean; align?: "left" | "center" | "right"; fill?: string } & TOfItem)
  | ({ op: "box"; box: [number, number, number, number] } & TOfItem)
  | ({ op: "remove" } & TOfItem)
  /** 그림을 바꾼다. item이 없으면 box 자리에 새로 놓는다. */
  | { op: "picture"; page: string; item?: string; box?: [number, number, number, number]; picture: string }
  | { op: "background"; page: string; color: string }
  /** 그 쪽의 발표자 메모를 통째로 */
  | { op: "notes"; page: string; lines: string[] }
  /** 쪽을 새로 만든 쪽(초안 pages의 번호들)으로 바꾼다 */
  | { op: "redo"; page: string; pages: number[] }
  /** after 뒤에 넣거나 옮긴다. null이면 맨 앞 */
  | { op: "insert"; after: string | null; pages: number[] }
  | { op: "move"; page: string; after: string | null }
  | { op: "delete"; page: string };
export type TDeckEdits = { key: string; ops: TDeckEdit[] };
