/** 그림 보기에 쓰는 작은 그림을 이 화면에서 만들어 서버에 맡긴다(부르는 곳은 저장할 때와 thumbMaker.ts). 못 만들면 종류 그림이 대신 보인다. */
import { createRoot } from "react-dom/client";
import { loadDeckEngine, openDeck, TDeckFile } from "components/deck/deckFile";
import { hwpBytes, THwpFile } from "components/hwp/hwpFile";
import { sheetsOf, TBook } from "components/sheetBook/book";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveItem } from "types/drive";
import { isTextOnly, modeOf, TFileMode } from "../driveKinds";
import { isWord } from "./asDocument";
import { readContent, TContent } from "./fileContent";
import { drawHwp } from "./hwpThumb";
import { blank, drawPicture, HEIGHT, isPlain, sendThumb, THUMB_PIXELS, WIDTH } from "./imageThumb";
import { drawHtml, drawMarkdown, drawSite, drawText } from "./pageThumb";
import { drawPdf } from "./pdfThumb";
import { drawSheet } from "./sheetThumb";

const drawDeck = async (file: TDeckFile): Promise<HTMLCanvasElement | null> => {
  const [engine, deck] = await Promise.all([loadDeckEngine(), openDeck(file)]);
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    const [slide] = deck.slides;
    if (!slide) return null;
    await engine.warmImages([slide]);
    root.render(<engine.DeckThumb slide={slide} width={THUMB_PIXELS} />);
    await new Promise((resolve) => {
      window.setTimeout(resolve, 100);
    });
    engine.drawNow();
    const layers = Array.from(host.querySelectorAll("canvas"));
    if (!layers.length) return null;
    const { canvas, context } = blank();
    const height = (WIDTH * slide.heightPx) / slide.widthPx;
    layers.forEach((layer) => context.drawImage(layer, 0, (HEIGHT - height) / 2, WIDTH, height));
    return isPlain(canvas) ? null : canvas;
  } finally {
    root.unmount();
    deck.dispose();
  }
};

const drawBook = (book: TBook): HTMLCanvasElement => {
  const { canvas, context } = blank();
  drawSheet(context, book, sheetsOf(book).find(({ hidden }) => !hidden) ?? sheetsOf(book)[0], { width: WIDTH, height: HEIGHT });
  return canvas;
};

const drawContent = async (mode: TFileMode, content: TContent): Promise<HTMLCanvasElement | null> => {
  if (mode === "slides") return drawDeck(content as TDeckFile);
  if (mode === "hwp") return drawHwp(await hwpBytes(content as THwpFile));
  if (mode === "sheet") return drawBook(content as TBook);
  if (mode === "site") return drawSite(content as string);
  return mode === "document" ? drawMarkdown(content as string) : drawText(content as string);
};

/** 저장한 내용으로. 그림 때문에 하던 일이 막히지 않게 오류는 적어 두기만 한다. */
export const sendContentThumb = async (item: TDriveItem, mode: TFileMode, content: TContent) => {
  try {
    await sendThumb(item, await drawContent(mode, content));
  } catch (error) {
    console.warn("DRIVE_THUMB", error);
  }
};

/** 파일을 받아 그린다. 그릴 것이 없으면(빈 파일) null */
export const drawItem = async (item: TDriveItem): Promise<HTMLCanvasElement | null> => {
  const mode = modeOf(item);
  if (mode === "hwp") {
    try {
      return await drawHwp(new Uint8Array(await DriveAPI.RContent(item.id)));
    } catch (error) {
      console.warn("HWP_THUMB", error);
      return drawText((await DriveAPI.RText(item.id)).text);
    }
  }
  if (mode) return drawContent(mode, await readContent(mode, await DriveAPI.RContent(item.id)));
  if (isWord(item)) return drawHtml(await DriveAPI.RHtml(item.id));
  if (isTextOnly(item)) return drawText((await DriveAPI.RText(item.id)).text);
  const bytes = await DriveAPI.RContent(item.id);
  return item.ext === "pdf" ? drawPdf(bytes) : drawPicture(new Blob([bytes]));
};
