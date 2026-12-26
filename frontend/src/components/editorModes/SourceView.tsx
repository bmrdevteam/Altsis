import type { TDeckFile } from "components/deck/deckFile";
import DeckView from "components/deck/DeckView";
import type { TBook } from "components/sheetBook/book";
import SheetView from "components/sheetBook/SheetView";
import SiteView from "components/sitePage/SiteView";
import type { TSourceMode } from "./editorModes";
import type { TSourceContent } from "./sources";

type Props = { mode: TSourceMode; content: TSourceContent };

/** 원본을 읽는 칸 */
const SourceView = ({ mode, content }: Props) => {
  if (mode === "sheet") return <SheetView book={content as TBook} />;
  if (mode === "slides") return <DeckView file={content as TDeckFile} />;
  return <SiteView html={content as string} />;
};

export default SourceView;
