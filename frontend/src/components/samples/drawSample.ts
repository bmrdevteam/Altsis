import { SOURCES, TSourceContent } from "components/editorModes/sources";
import type { TSourceMode } from "components/editorModes/editorModes";
import type { TDocStart } from "pages/boards/postMode/docStart";
import { DECK_LOOK_IDS, DECK_LOOKS, TDeckLookId } from "./deckLooks";
import { deckOf } from "./deckOf";
import { FACE_IDS } from "./faces";
import { LOOK_IDS, LOOKS, TLookId } from "./looks";
import { drawApp } from "./render/app";
import { drawPages } from "./render/deck";
import { drawDoc } from "./render/doc";
import { drawSheet } from "./render/sheet";
import { drawSite, TSiteStyleId } from "./render/site";
import { SKIN_IDS, SKINS, TSkinId } from "./skins";
import type { TSample, TSampleContext } from "./types";

/** 견본에 입힐 수 있는 스타일. 발표와 홈페이지, 웹앱에는 문서와 시트에 없는 스타일이 더 있다. */
export type TStyleId = TSiteStyleId | TSkinId | TDeckLookId;
export const SITE_STYLES: readonly TStyleId[] = [...LOOK_IDS, ...FACE_IDS];
export const stylesOf = (sample: TSample): readonly TStyleId[] => (sample.app ? SKIN_IDS : sample.mode === "site" ? SITE_STYLES : sample.mode === "slides" ? DECK_LOOK_IDS : LOOK_IDS);

/** 내용에 스타일을 입힌 문서 하나 */
export type TDrawnSample = { title: string } & (
  | { mode: "document"; content: string }
  | { mode: TSourceMode; content: TSourceContent }
);

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

export const drawSample = async (sample: TSample, styleId: TStyleId, context: TSampleContext): Promise<TDrawnSample> => {
  if (sample.app) {
    const content = sample.make(context);
    return { mode: "site", title: oneLine(content.name), content: drawApp(content, SKINS[styleId as TSkinId]) };
  }
  const look = LOOKS[styleId as TLookId];
  switch (sample.mode) {
    case "document": {
      const content = sample.make(context);
      return { mode: "document", title: oneLine(content.title), content: drawDoc(content, look) };
    }
    case "sheet": {
      const content = sample.make(context);
      return { mode: "sheet", title: oneLine(content.pages[0].title), content: drawSheet(content, look) };
    }
    case "slides": {
      const content = sample.make(context);
      return { mode: "slides", title: oneLine(content.pages[0].title), content: await deckOf(drawPages(content, DECK_LOOKS[styleId as TDeckLookId])) };
    }
    default: {
      const content = sample.make(context);
      return { mode: "site", title: oneLine(content.name), content: drawSite(content, styleId as TSiteStyleId) };
    }
  }
};

/** 그린 견본으로 시작할 새 문서 */
export const sampleStart = async (drawn: TDrawnSample): Promise<TDocStart> =>
  drawn.mode === "document"
    ? { importedMarkdown: drawn.content, importedTitle: drawn.title }
    : {
        importedMode: drawn.mode,
        importedFile: await SOURCES[drawn.mode].toFile(drawn.content, drawn.title),
        importedTitle: drawn.title,
      };
