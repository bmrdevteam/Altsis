import type { TDraftLook } from "components/deck/deckBundle";
import { loadDeckEngine, readDeck, TDeckFile } from "components/deck/deckFile";
import type { TPageSpec } from "./render/deckKit";

/** 짜임으로 만드는 쪽에만 쓰는 색. 견본은 모두 그린 대로 놓이므로 자리만 채운다. */
const SPARE: TDraftLook = { bg: "#ffffff", ink: "#111111", deep: "#111111", on: "#ffffff", soft: "#f2f2f2", accent: "#111111" };

/** 쪽 사양으로 발표 파일을 만든다 */
export const deckOf = async (specs: TPageSpec[]): Promise<TDeckFile> => {
  const { Deck } = await loadDeckEngine();
  const deck = await Deck.outline([]);
  try {
    const placed = await deck.insertDraft(0, { look: SPARE, pages: specs.map((spec) => ({ layout: "list", title: "", spec, own: true })) }, new Map());
    if (!placed) throw new Error("SAMPLE_DECK");
    return await readDeck(deck);
  } finally {
    deck.dispose();
  }
};
