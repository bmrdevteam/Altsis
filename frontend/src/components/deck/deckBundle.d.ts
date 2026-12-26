/**
 * 발표 엔진 묶음의 모습. 구현은 frontend/deck/src에 있고 deck/build.js가 deckBundle.js로 만든다.
 * 무거우므로 deckEngine.ts를 거쳐 쓸 때만 받는다.
 */
import type { ComponentType } from "react";

/** 그릴 쪽 하나. 안쪽은 엔진만 안다. */
export type TSlide = { readonly partPath: string; readonly widthPx: number; readonly heightPx: number };

/** 글로 새 발표를 만들 때의 쪽 */
export type TOutlinePage = {
  /** 제목과 부제목만 있는 첫 쪽 */
  cover?: boolean;
  title: string;
  lines: { text: string; level?: number; bold?: boolean }[];
  table?: string[][];
  picture?: { bytes: Uint8Array; ext: string; width: number; height: number };
};

/** Alter가 쓴 발표 초안. 칸의 뜻은 deck/src/draft/types.ts에 있다. */
export type TDraftItem = { h: string; t?: string };
export type TDraftLook = { bg: string; ink: string; deep: string; on: string; soft: string; accent: string };
export type TDraftPage = {
  layout: "cover" | "ask" | "list" | "points" | "steps" | "compare" | "table" | "big" | "end";
  title: string;
  sub?: string;
  num?: string;
  items?: TDraftItem[];
  sides?: { h: string; items: TDraftItem[] }[];
  rows?: string[][];
  picture?: string;
  spec?: unknown;
  /** 앱이 그린 쪽(견본). 자리를 다시 보지 않고 그린 대로 놓는다 */
  own?: boolean;
};
export type TDeckDraft = { look: TDraftLook; pages: TDraftPage[] };
export type TDraftPictures = ReadonlyMap<string, { bytes: Uint8Array; ext: string; width: number; height: number }>;
/** 넣은 결과. plain은 그린 대로 놓을 수 없어 정해진 짜임으로 만든 쪽의 수. undo는 그 뒤로 고쳤으면 false */
export type TDraftPlaced = { count: number; plain: number; undo: () => boolean };

export type TAlign = "left" | "center" | "right" | "justify";
export type TPick = {
  kind: "text" | "shape" | "line" | "picture" | "table" | "group" | "other";
  count: number;
  typing: boolean;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  size?: number;
  color?: string;
  align?: TAlign;
  bullet: boolean;
  fill?: string;
  stroke?: string;
};
export type TDeckState = {
  page: number;
  slides: readonly TSlide[];
  selected: readonly string[];
  drawing: string | null;
  pick: TPick | null;
  canUndo: boolean;
  canRedo: boolean;
};

export class Deck {
  static open(bytes: ArrayBuffer | Uint8Array): Promise<Deck>;
  static outline(pages: TOutlinePage[]): Promise<Deck>;
  readonly slides: readonly TSlide[];
  texts(): string[];
  /** 쪽마다 쓰인 글과 그림. 그림의 주소는 dispose할 때까지 쓸 수 있다. */
  drafts(): string[];
  /** 초안의 쪽들을 page 뒤에 넣는다. 손대지 않은 새 발표면 빈 쪽 대신 들어간다 */
  insertDraft(page: number, draft: TDeckDraft, pictures: TDraftPictures): Promise<{ page: number; count: number; plain: number } | null>;
  bytes(): Promise<Uint8Array>;
  dispose(): void;
}

export class DeckController {
  constructor(deck: Deck, onEdit?: () => void);
  getState: () => TDeckState;
  subscribe: (listener: () => void) => () => void;
  dispose(): void;
  settle(): void;
  goTo(page: number): void;
  toggle(name: "bold" | "italic" | "underline"): void;
  resizeText(step: 1 | -1): void;
  setSize(size: number): void;
  setColor(color: string): void;
  setAlign(align: TAlign): void;
  toggleBullet(): void;
  setFill(color: string | null): void;
  setStroke(color: string | null): void;
  order(dir: "front" | "back" | "forward" | "backward"): void;
  alignTo(edge: "left" | "centerH" | "right" | "top" | "centerV" | "bottom"): void;
  toggleGroup(): void;
  draw(kind: string | null): void;
  addTable(rows: number, cols: number): void;
  addPicture(bytes: Uint8Array, ext: string, size: { width: number; height: number }, at?: { x: number; y: number }): void;
  duplicate(): void;
  remove(): void;
  table(kind: "insert-row" | "delete-row" | "insert-col" | "delete-col"): void;
  addPage(layout: string): void;
  duplicatePage(page?: number): void;
  removePage(page?: number): void;
  movePage(from: number, to: number): void;
  setBackground(color: string | null): void;
  insertDraft(draft: TDeckDraft, pictures: TDraftPictures): Promise<TDraftPlaced | null>;
  undo(): void;
  redo(): void;
}

export const DeckStage: ComponentType<{
  deck: DeckController;
  width: number;
  prompts: { title: string; subtitle: string; body: string };
  onImage: (file: File, at?: { x: number; y: number }) => void;
}>;
export const DeckThumb: ComponentType<{ slide: TSlide; width: number }>;
/** 도구가 초점을 가져가기 전에 치던 자리를 적어 둔다 */
export const keepSelection: () => void;
/** 아직 그리지 않은 쪽의 그림도 읽어 둔다 */
export const warmImages: (slides: readonly TSlide[]) => Promise<unknown>;
/** 아직 그리지 않은 것까지 지금 그린다(인쇄 직전) */
export const drawNow: () => void;
