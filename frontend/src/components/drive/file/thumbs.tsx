/** 그림 보기에 쓰는 작은 그림을 이 화면에서 만들어 서버에 맡긴다. 못 만들면 종류 그림이 대신 보인다. */
import { createRoot } from "react-dom/client";
import { loadDeckEngine, openDeck, TDeckFile } from "components/deck/deckFile";
import { sheetsOf, TBook } from "components/sheetBook/book";
import { TDriveItem } from "types/drive";
import type { TFileMode } from "../driveKinds";
import type { TContent } from "./fileContent";
import { blank, HEIGHT, sendThumb, WIDTH } from "./imageThumb";
import { drawSheet } from "./sheetThumb";

const drawDeck = async (file: TDeckFile): Promise<HTMLCanvasElement | null> => {
  const [engine, deck] = await Promise.all([loadDeckEngine(), openDeck(file)]);
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    const [slide] = deck.slides;
    if (!slide) return null;
    await engine.warmImages([slide]);
    root.render(<engine.DeckThumb slide={slide} width={WIDTH} />);
    await new Promise((resolve) => {
      window.setTimeout(resolve, 100);
    });
    engine.drawNow();
    const layers = Array.from(host.querySelectorAll("canvas"));
    if (!layers.length) return null;
    const { canvas, context } = blank();
    const height = (WIDTH * slide.heightPx) / slide.widthPx;
    layers.forEach((layer) => context.drawImage(layer, 0, (HEIGHT - height) / 2, WIDTH, height));
    return canvas;
  } finally {
    root.unmount();
    deck.dispose();
  }
};

export const hasThumb = (mode: TFileMode | null): boolean => mode === "sheet" || mode === "slides";

/** 저장했거나 연 내용으로. 그림 때문에 하던 일이 막히지 않게 오류는 적어 두기만 한다. */
export const sendContentThumb = async (item: TDriveItem, mode: TFileMode, content: TContent) => {
  try {
    if (mode === "slides") await sendThumb(item, await drawDeck(content as TDeckFile));
    if (mode === "sheet") {
      const { canvas, context } = blank();
      const book = content as TBook;
      drawSheet(context, book, sheetsOf(book).find(({ hidden }) => !hidden) ?? sheetsOf(book)[0], { width: WIDTH, height: HEIGHT });
      await sendThumb(item, canvas);
    }
  } catch (error) {
    console.warn("DRIVE_THUMB", error);
  }
};
