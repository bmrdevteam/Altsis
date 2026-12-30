/**
 * 발표 엔진 묶음의 모습. 구현은 frontend/deck/src에 있고 deck/build.js가 deckBundle.js로 만든다.
 * 무거우므로 deckEngine.ts를 거쳐 쓸 때만 받는다.
 */
import type { ComponentType } from "react";

/** 그릴 쪽 하나. 안쪽은 엔진만 안다. */
export type TSlide = {
  readonly partPath: string;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly nodes: readonly { sourceId: string; box: { x: number; y: number; w: number; h: number } }[];
};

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
  /** 표지에만 */
  kicker?: string;
  foot?: string;
  num?: string;
  items?: TDraftItem[];
  sides?: { h: string; items: TDraftItem[] }[];
  rows?: string[][];
  /** 발표자 메모 */
  notes?: string;
  picture?: string;
  spec?: unknown;
  /** 앱이 그린 쪽(견본). 자리를 다시 보지 않고 그린 대로 놓는다 */
  own?: boolean;
};
/** Alter가 읽는 열린 발표. 안쪽은 엔진이 적고 서버가 읽는다(deck/src/draft/types.ts). */
export type TDeckView = { key: string; page: number; pages: { id: string }[]; /** 입고 있는 견본 스타일 */ wears?: string };
/** 있는 쪽을 고치는 일 하나. n은 화면에 보일 쪽 번호, to는 옮길 곳 앞의 쪽(0이면 맨 앞) */
export type TDeckEdit = {
  op: "text" | "rows" | "style" | "box" | "remove" | "picture" | "background" | "notes" | "redo" | "insert" | "move" | "delete";
  n: number;
  to?: number;
  lines?: string[];
  rows?: string[][];
  /** 그림 번호 */
  picture?: string;
  /** 새로 넣는 쪽(초안 pages의 번호) */
  pages?: number[];
};
/** 견본의 스타일로 그리는 법(samples/deckDraft.ts) */
export type TDraftStyle = {
  draw: (page: TDraftPage, at: number) => { background: string; elements: Record<string, unknown>[] };
  numberAt?: { x: number; y: number }[];
};
/** edits가 있으면 열린 발표를 고친다. 그때 pages는 고치면서 새로 넣는 쪽들이다. */
export type TDeckDraft = { look: TDraftLook; pages: TDraftPage[]; edits?: { key: string; ops: TDeckEdit[] }; style?: TDraftStyle };
export type TDraftPictures = ReadonlyMap<string, { bytes: Uint8Array; ext: string; width: number; height: number }>;
/**
 * 넣은 결과. plain은 그린 대로 놓을 수 없어 정해진 짜임으로 만든 쪽의 수. undo는 그 뒤로 고쳤으면 false.
 * 고치는 초안이면 changed는 한 일, skipped는 하지 못한 일의 수, tight는 글이 넘치거나 겹친 쪽(1부터)
 */
export type TDraftPlaced = { count: number; plain: number; changed?: number; skipped?: number; /** 모든 쪽의 스타일을 바꿨다 */ restyled?: boolean; tight?: number[]; undo: () => boolean };

/** 스타일을 갈아입힐 때 읽는 쪽의 모습과 갈아입히는 법. 뜻은 deck/src/wear/types.ts에 있다. */
export type TWornRun = { text: string; size?: number; color?: string; bold?: boolean; italic?: boolean; font?: string };
export type TWornLine = { align: string; bullet: boolean; runs: TWornRun[] };
export type TWornCell = { lines: TWornLine[]; fill?: string };
export type TWornPart = {
  id: string;
  kind: "text" | "shape" | "table" | "other";
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
  lines?: TWornLine[];
  rows?: TWornCell[][];
  columns?: number[];
  special?: boolean;
};
export type TWornPage = { bg?: string; parts: TWornPart[] };
export type TWornDeck = { redrawable: boolean; pages: TWornPage[] };
export type TRepaint = { id: string; ink: Record<string, string>; fill: Record<string, string>; font: Record<string, string> };
export type TDress = { page: number; bg?: string; repaint: TRepaint[]; redraw?: { drop: string[]; elements: unknown[] } };

export type TAlign = "left" | "center" | "right" | "justify";
export type TPick = {
  kind: "text" | "shape" | "line" | "picture" | "table" | "chart" | "group" | "other";
  count: number;
  typing: boolean;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  font?: string;
  size?: number;
  color?: string;
  align?: TAlign;
  bullet: boolean;
  /** 글머리가 번호인가 */
  numbered: boolean;
  /** 고른 칸들을 합칠 수 있으면 merge, 합친 칸 하나면 split */
  merge?: "merge" | "split";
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

/** 쪽이 나올 때의 움직임 */
export type TTurn = "none" | "fade" | "push" | "wipe";
/** 링크가 가는 곳: 주소나 쪽 번호(0부터) */
export type TGoal = { url: string } | { page: number };
export type TPageFacts = { notes: string; turn: TTurn; links: { id: string; goal: TGoal }[] };
export type TChartKind = "bar" | "barStacked" | "line" | "area" | "pie" | "doughnut";
export type TChartData = { kind: TChartKind; title: string; categories: string[]; series: { name: string; values: number[] }[] };
/** 그림에서 잘라 낸 몫. 왼쪽·위·오른쪽·아래, 0부터 1 */
export type TCrop = { l: number; t: number; r: number; b: number };

export class Deck {
  static open(bytes: ArrayBuffer | Uint8Array): Promise<Deck>;
  static outline(pages: TOutlinePage[]): Promise<Deck>;
  readonly slides: readonly TSlide[];
  /** 첫 쪽의 제목. 없으면 빈 글 */
  title(): string;
  texts(): string[];
  /** 발표 화면이 보는 그 쪽의 메모·움직임·링크 */
  facts(page: number): TPageFacts;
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
  toggle(name: "bold" | "italic" | "underline" | "strike"): void;
  resizeText(step: 1 | -1): void;
  setSize(size: number): void;
  setFont(family: string): void;
  /** 줄 간격(%). 100이 한 줄 */
  setLineSpacing(percent: number): void;
  setColor(color: string): void;
  setAlign(align: TAlign): void;
  toggleBullet(kind?: "char" | "number"): void;
  mergeCells(): void;
  link(): TGoal | null;
  setLink(goal: TGoal | null): void;
  /** 고른 차트의 자료. 여기서 넣은 차트가 아니면 null */
  chart(): TChartData | null;
  putChart(chart: TChartData): void;
  /** 고른 그림의 원본과 자른 자리. 자를 수 없으면 null */
  cropping(): { src: string; rect: TCrop } | null;
  crop(rect: TCrop): void;
  notes(page?: number): string;
  setNotes(text: string, page?: number): void;
  turn(page?: number): TTurn;
  setTurn(turn: TTurn, everywhere?: boolean): void;
  isNumbered(): boolean;
  togglePageNumbers(): void;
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
  /** Alter가 읽을 모습. 아직 아무것도 없는 발표면 null */
  view(): TDeckView | null;
  insertDraft(draft: TDeckDraft, pictures: TDraftPictures): Promise<TDraftPlaced | null>;
  /** 방금 한 일을 되돌리는 것. 그 뒤로 고쳤으면 하지 않고 false */
  undoing(): () => boolean;
  /** 갈아입힐 쪽들의 모습 */
  worn(): TWornDeck;
  /** 갈아입힌다(되돌리기 한 번). trying이면 화면에만 입혀 보고 takeOff로 벗는다. */
  wear(pages: readonly TDress[], trying?: boolean): Promise<boolean>;
  takeOff(): void;
  /** 첫 쪽만 갈아입힌 그림 */
  fitted(pages: readonly TDress[]): Promise<TSlide>;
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
