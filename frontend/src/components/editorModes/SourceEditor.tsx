import { forwardRef, Ref } from "react";
import DeckEditor, { TDeckEditorHandle } from "components/deck/DeckEditor";
import type { TDeckFile } from "components/deck/deckFile";
import type { TBook } from "components/sheetBook/book";
import SheetEditor, { TSheetEditorHandle } from "components/sheetBook/SheetEditor";
import SiteEditor, { TSiteEditorHandle } from "components/sitePage/SiteEditor";
import type { TSourceMode } from "./editorModes";
import type { TSourceContent } from "./sources";

/** 고치는 칸에서 지금 내용을 받는 손잡이. 읽기만 하는 칸이면 비어 있다. */
export type TSourceHandle = { read: () => Promise<TSourceContent>; /** 여는 일이 끝났는가. 없으면 늘 열려 있다. */ opened?: () => boolean; /** 쓰던 것을 멈추지 않고 본 지금 내용. 없으면 read가 그렇다 */ peek?: () => Promise<TSourceContent> } & Partial<Pick<TDeckEditorHandle, "text" | "deckView" | "insertDraft">> &
  Partial<Pick<TSheetEditorHandle, "view" | "insertSheetDraft">> &
  Partial<Pick<TSiteEditorHandle, "html" | "rewrite">>;

type Props = {
  mode: TSourceMode;
  /** 열 내용. 다른 것으로 바뀌면 새로 연다. */
  content: TSourceContent;
  /** 고치는 칸의 높이를 정하는 틀 */
  className: string;
  onEdit: () => void;
  /** 고친 뒤 칸이 사라질 때 마지막 내용을 넘긴다 */
  onClose?: (content: TSourceContent) => void;
};

/** 원본을 고치는 칸 */
const SourceEditor = forwardRef<TSourceHandle, Props>(({ mode, content, className, onEdit, onClose }, ref) => (
  <div className={className}>
    {mode === "sheet" && <SheetEditor ref={ref as Ref<TSheetEditorHandle>} book={content as TBook} onEdit={onEdit} onClose={onClose} />}
    {mode === "slides" && <DeckEditor ref={ref as Ref<TDeckEditorHandle>} file={content as TDeckFile} onEdit={onEdit} onClose={onClose} />}
    {mode === "site" && <SiteEditor ref={ref as Ref<TSiteEditorHandle>} html={content as string} onEdit={onEdit} onClose={onClose} />}
  </div>
));
SourceEditor.displayName = "SourceEditor";

export default SourceEditor;
