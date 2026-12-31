import { fileNameOf } from "components/editorModes/fileName";
import { embedPictures } from "components/editorModes/pictures";
import i18n from "i18n";
import type { Deck, TOutlinePage } from "./deckBundle";
import { outlineOf, TDraftPage } from "./outline";
import { readPicture } from "./picture";

export const PPTX_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
export const isPptxName = (name: string): boolean => /\.pptx$/i.test(name);

/** 화면에 연 발표. 파일이 아직 없으면 draft(그림이 담긴 글)로 새로 만든다. title은 고친 발표의 첫 쪽 제목이다. */
export type TDeckFile = { readonly bytes?: Uint8Array; readonly text: string; readonly draft?: string; readonly title?: string };

/** 엔진은 무거워서 발표를 열 때만 받는다 */
export const loadDeckEngine = () => import("./deckBundle");

/** 발표에 쓰인 글(마크다운) */
export const textOf = (deck: Deck): string => deck.texts().filter(Boolean).join("\n\n");

/** 쪽에 놓을 그림을 읽는다. 읽지 못하는 그림은 뺀다. */
const withPicture = async ({ picture, ...page }: TDraftPage): Promise<TOutlinePage> => {
  if (!picture) return page;
  try {
    const blob = await (await fetch(picture)).blob();
    return { ...page, picture: await readPicture(new File([blob], "picture", { type: blob.type })) };
  } catch (error) {
    console.warn("DECK_PICTURE", error);
    return page;
  }
};
const hasContent = ({ title, lines, table, picture }: TOutlinePage) => !!(title || lines.length || table || picture);

export const openDeck = async ({ bytes, draft }: TDeckFile): Promise<Deck> => {
  const { Deck } = await loadDeckEngine();
  if (bytes) return Deck.open(bytes);
  const pages = await Promise.all(outlineOf(draft ?? "").map(withPicture));
  return Deck.outline(pages.filter(hasContent));
};
export const readDeck = async (deck: Deck): Promise<TDeckFile> => ({ text: textOf(deck), title: deck.title(), bytes: await deck.bytes() });

export const deckFromBytes = async (buffer: ArrayBuffer): Promise<TDeckFile> => {
  const bytes = new Uint8Array(buffer);
  const deck = await openDeck({ bytes, text: "" });
  const text = textOf(deck);
  deck.dispose();
  return { bytes, text };
};

/** 넘친 내용을 같은 제목으로 이어 놓은 쪽이면 제목을 한 번만 둔다 */
const joinPages = (pages: string[]) => {
  const titleOf = (page = "") => /^## .+/.exec(page)?.[0];
  return pages
    .map((page, index) => (titleOf(page) && titleOf(page) === titleOf(pages[index - 1]) ? page.replace(/^## .+\s*/, "") : page))
    .filter(Boolean)
    .join("\n\n");
};

/** 다른 모드로 옮길 글. 발표에 담긴 그림도 함께 간다. */
export const deckDraft = async (file: TDeckFile): Promise<string> => {
  const deck = await openDeck(file);
  try {
    return await embedPictures(joinPages(deck.drafts()));
  } finally {
    deck.dispose();
  }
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
