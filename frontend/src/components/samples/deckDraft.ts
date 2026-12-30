/**
 * Alter가 쓴 발표의 쪽을 견본의 스타일로 그린다. 서버(aiDrafts/skills/deck)는 글과 스타일 이름만 준다.
 * 글의 길이를 보고 알맞은 짜임을 고르고, 칸에 맞춰 글자를 줄이거나 쪽을 나누는 일은 엔진이 한다(deck/src/draft/build.ts).
 */
import type { TDeckDraft, TDraftItem, TDraftLook, TDraftPage, TDraftPictures, TDraftPlaced, DeckController } from "components/deck/deckBundle";
import { DECK_LOOKS, TDeckLook, TDeckLookId } from "./deckLooks";
import { drawPage, numberSpot } from "./render/deck";
import { dressDeck } from "./render/deckDress";
import { PAGE } from "./render/deckShapes";
import type { TItem, TSlidePage } from "./types";

/** 수 하나와 짧은 단위 */
const FIGURE = /^\D{0,2}([\d,]+(?:\.\d+)?)\s?(\S{0,3})$/;
/** 크게 보일 수인가. 「3월, 4월」·「1교시, 2교시」처럼 같은 단위로 커지기만 하면 차례나 때를 말하는 것이라 뺀다. */
const areFigures = (items: TDraftItem[]) => {
  const found = items.map(({ h, t }) => (t ? FIGURE.exec(h) : null));
  if (items.length < 2 || found.some((one) => !one)) return false;
  const [values, units] = [found.map((one) => Number(one![1].replace(/,/g, ""))), found.map((one) => one![2])];
  return units.some((unit) => unit !== units[0]) || values.some((value, at) => at > 0 && value <= values[at - 1]);
};
const MOST_CARDS = 4;
/** 나란한 칸이 쓰는 너비와 칸 안의 여백, 칸 제목의 글자 하나(px) */
const CARDS = { width: 1088, gap: 24, pad: 56, letter: 32 };

const widthOf = (text: string) => Array.from(text).reduce((sum, char) => sum + (char.charCodeAt(0) > 0x2e7f ? 1 : 0.55), 0) * CARDS.letter;
/** 제목이 한 줄로 들어가 칸을 나란히 놓을 수 있는가 */
const fitsCards = (items: TDraftItem[]) =>
  items.length <= MOST_CARDS && items.every(({ h }) => widthOf(h) <= (CARDS.width - CARDS.gap * (items.length - 1)) / items.length - CARDS.pad);

const oneLine = ({ h, t }: TDraftItem) => (t ? `${h}: ${t}` : h);
/** 설명이 몇 줄에만 있으면 칸이 들쭉날쭉해 한 줄로 잇는다 */
const evened = (items: TDraftItem[] = []): TDraftItem[] =>
  items.some(({ t }) => t) && items.some(({ t }) => !t) ? items.map((item) => ({ h: oneLine(item) })) : items;
const itemsOf = (items: TDraftItem[]): TItem[] => items.map(({ h, t = "" }) => ({ title: h, text: t }));

export const slideOf = (page: TDraftPage): TSlidePage => {
  const { layout, title, sub = "", num = "", kicker = "", foot = "", sides = [], rows = [] } = page;
  const items = evened(page.items);
  const listed: TSlidePage = { kind: "agenda", title, items: itemsOf(items) };
  switch (layout) {
    case "cover":
      return { kind: "cover", kicker, title, sub, foot };
    case "ask":
      return { kind: "statement", kicker: "", title, text: sub };
    case "big":
      return { kind: "statement", kicker: title, title: num, text: sub };
    case "points":
      if (items.length <= MOST_CARDS && areFigures(items)) {
        return { kind: "figures", title, items: items.map(({ h, t = "" }) => ({ value: h, label: t, text: "" })) };
      }
      return fitsCards(items) ? { ...listed, kind: "points" } : listed;
    case "steps":
      return fitsCards(items) ? { ...listed, kind: "steps" } : listed;
    case "compare":
      return { kind: "compare", title, sides: sides.map(({ h, items: said }) => ({ title: h, items: said.map(oneLine) })) };
    case "table":
      return { kind: "table", title, rows };
    case "end":
      if (!items.length) return { kind: "end", title, text: sub, foot: "" };
      return items.length > 1 && fitsCards(items) ? { ...listed, kind: "points" } : listed;
    default:
      return listed;
  }
};

/** 그림이 서는 오른쪽 자리. 글은 그 왼쪽에만 놓는다 */
const PHOTO = 400;
const photoRoom = { ...PAGE, w: PAGE.w - PHOTO };

const draw = (look: TDeckLook) => (page: TDraftPage, at: number) => {
  if (!page.picture) return drawPage(slideOf(page), look, at);
  const { background, elements } = drawPage(slideOf(page), look, at, photoRoom);
  return { background, elements: [...elements, { type: "image", url: page.picture, x: photoRoom.w, y: 0, w: PHOTO, h: PAGE.h }] };
};

/** 스타일을 빼고 그릴 때 쓰는 색 */
const plainColors = ({ paper, ink, deep, on, soft, spark, frame, main }: TDeckLook): TDraftLook => ({
  bg: paper,
  ink,
  deep: frame === "round" ? main : deep,
  on: frame === "round" ? paper : on,
  soft,
  accent: spark,
});

/** 서버의 초안. dress는 입힐 스타일(열린 발표에서는 새 쪽이나 갈아입힐 스타일)이다. */
export type TDressedDeck = TDeckDraft & { dress?: TDeckLookId };

/** 초안을 넣고, 스타일을 바꾸는 말이면 이어서 모든 쪽을 갈아입힌다. 되돌리기는 둘을 함께 되돌린다. */
export const putDeckDraft = async (
  deck: DeckController,
  { dress, ...draft }: TDressedDeck,
  pictures: TDraftPictures,
  worn: TDeckLookId | null,
): Promise<TDraftPlaced | null> => {
  if (!dress) return deck.insertDraft(draft, pictures);
  const to = DECK_LOOKS[dress];
  const from = draft.edits && worn ? DECK_LOOKS[worn] : to;
  const styled = { ...draft, look: plainColors(from), style: { draw: draw(from), numberAt: [numberSpot(from), numberSpot(from, photoRoom)] } };
  const placed = !draft.edits || draft.edits.ops.length ? await deck.insertDraft(styled, pictures) : null;
  if (from === to) return placed;
  if (!(await deck.wear(dressDeck(deck.worn(), from, to)))) return placed;
  const undoWear = deck.undoing();
  return {
    count: 0,
    plain: 0,
    ...placed,
    restyled: true,
    undo: () => undoWear() && (placed?.undo() ?? true),
  };
};
