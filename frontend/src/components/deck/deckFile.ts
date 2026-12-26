import { fileNameOf } from "components/editorModes/fileName";
import i18n from "i18n";
import type { Deck } from "./deckBundle";
import { outlineOf } from "./outline";

export const PPTX_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
export const isPptxName = (name: string): boolean => /\.pptx$/i.test(name);

/** 화면에 연 발표. 파일이 아직 없으면 text로 새로 만든다. */
export type TDeckFile = { readonly bytes?: Uint8Array; readonly text: string };

/** 엔진은 무거워서 발표를 열 때만 받는다 */
export const loadDeckEngine = () => import("./deckBundle");

/** 발표에 쓰인 글(마크다운) */
export const textOf = (deck: Deck): string => deck.texts().filter(Boolean).join("\n\n");

export const openDeck = async ({ bytes, text }: TDeckFile): Promise<Deck> => {
  const { Deck } = await loadDeckEngine();
  return bytes ? Deck.open(bytes) : Deck.outline(outlineOf(text));
};
export const readDeck = async (deck: Deck): Promise<TDeckFile> => ({ text: textOf(deck), bytes: await deck.bytes() });

export const deckFromBytes = async (buffer: ArrayBuffer): Promise<TDeckFile> => {
  const bytes = new Uint8Array(buffer);
  const deck = await openDeck({ bytes, text: "" });
  const text = textOf(deck);
  deck.dispose();
  return { bytes, text };
};

export const deckName = (title: string) => fileNameOf(title, i18n.t("editor:mode.slides"), "pptx");

export const deckToFile = async (file: TDeckFile, title: string): Promise<File> => {
  let { bytes } = file;
  if (!bytes) {
    const deck = await openDeck(file);
    bytes = await deck.bytes();
    deck.dispose();
  }
  return new File([bytes], deckName(title), { type: PPTX_TYPE });
};
