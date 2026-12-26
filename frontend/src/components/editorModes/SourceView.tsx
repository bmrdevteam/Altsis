import type { TBook } from "components/sheetBook/book";
import SheetView from "components/sheetBook/SheetView";
import SiteView from "components/sitePage/SiteView";
import type { TSourceMode } from "./editorModes";
import type { TSourceContent } from "./sources";

type Props = { mode: TSourceMode; content: TSourceContent };

/** 원본을 읽는 칸 */
const SourceView = ({ mode, content }: Props) =>
  mode === "sheet" ? <SheetView book={content as TBook} /> : <SiteView html={content as string} />;

export default SourceView;
