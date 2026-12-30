import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import i18n from "i18n";
import type { DeckController, TWornPage } from "components/deck/deckBundle";
import type { TDeckEngine } from "components/deck/useDeck";
import DeckLookPanel from "./DeckLookPanel";
import { DECK_LOOK_IDS, DECK_LOOKS } from "./deckLooks";
import { drawPage } from "./render/deck";
import { placed } from "./render/deckRead";

/** 살구를 입은 한 쪽짜리 발표 */
const page = (): TWornPage => {
  const { background, elements } = drawPage({ kind: "end", title: "고맙습니다", text: "", foot: "" }, DECK_LOOKS.apricot, 0);
  const parts = placed({ background, elements }).map(({ type, x, y, w, h, fill, paragraphs }, at) => ({
    id: `${at}`, kind: type, x, y, w, h, fill,
    ...(paragraphs && { lines: paragraphs.map(({ align, runs }) => ({ align, bullet: false, runs: runs.map(({ text, sizePt, color, font, bold }) => ({ text, size: sizePt, color, font, bold })) })) }),
  }));
  return { bg: background, parts } as unknown as TWornPage;
};
const setup = () => {
  const deck = {
    worn: () => ({ redrawable: true, pages: [page()] }),
    getState: () => ({ slides: ["now"] }),
    fitted: jest.fn(async (dress) => dress[0].bg),
    takeOff: jest.fn(),
    wear: jest.fn(async () => true),
  };
  const engine = { DeckThumb: ({ slide }: { slide: unknown }) => <i data-testid="thumb">{String(slide)}</i> } as unknown as TDeckEngine;
  render(<DeckLookPanel engine={engine} deck={deck as unknown as DeckController} worn="apricot" onTry={jest.fn()} onClose={jest.fn()} />);
  return deck;
};
/** 판에 보이는 스타일의 이름 */
const shown = () => DECK_LOOK_IDS.map((id) => i18n.t(`boards:sample.look.${id}`)).filter((name) => screen.queryByRole("button", { name }));

test("열여섯 스타일을 저마다의 그림으로 보이고, 고르면 그 스타일로 다시 그린다", async () => {
  const deck = setup();
  expect(shown()).toHaveLength(DECK_LOOK_IDS.length);
  await waitFor(() => expect(screen.getAllByTestId("thumb")).toHaveLength(DECK_LOOK_IDS.length));
  fireEvent.click(screen.getByRole("button", { name: /칠판/ }));
  const [[dress]] = deck.wear.mock.calls as unknown as [{ bg: string; redraw: { elements: unknown[] } }[]][];
  expect(dress[0].bg).toBe(DECK_LOOKS.chalk.paper);
  expect(dress[0].redraw.elements.length).toBeGreaterThan(1);
});

test("「손으로 만든」을 고르면 공책·스크랩북·조각보·칠판만 남는다", async () => {
  setup();
  await waitFor(() => expect(screen.getAllByTestId("thumb")).toHaveLength(DECK_LOOK_IDS.length));
  fireEvent.click(screen.getByRole("button", { name: "손으로 만든" }));
  expect(shown()).toEqual(["칠판", "공책", "스크랩북", "조각보"]);
});
