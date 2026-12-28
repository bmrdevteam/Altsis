import type { TDeckFile } from "components/deck/deckFile";
import DeckView from "components/deck/DeckView";
import type { THwpFile } from "components/hwp/hwpFile";
import HwpPages from "components/hwp/HwpPages";
import type { TBook } from "components/sheetBook/book";
import SheetView from "components/sheetBook/SheetView";
import SiteView from "components/sitePage/SiteView";
import type { TSourceMode } from "./editorModes";
import type { TSourceContent } from "./sources";

type Props = {
  mode: TSourceMode;
  content: TSourceContent;
  /** 높이가 정해진 칸을 채운다(홈페이지만 다르다) */
  fill?: boolean;
};

/** 원본을 읽는 칸 */
const SourceView = ({ mode, content, fill }: Props) => {
  if (mode === "sheet") return <SheetView book={content as TBook} />;
  if (mode === "slides") return <DeckView file={content as TDeckFile} />;
  if (mode === "hwp") return <HwpPages file={content as THwpFile} />;
  return <SiteView html={content as string} fill={fill} />;
};

export default SourceView;
