import { forwardRef, Ref } from "react";
import { useTranslation } from "react-i18next";
import DeckEditor, { TDeckEditorHandle } from "components/deck/DeckEditor";
import type { TDeckFile } from "components/deck/deckFile";
import type { TBook } from "components/sheetBook/book";
import SheetEditor, { TSheetEditorHandle } from "components/sheetBook/SheetEditor";
import SiteEditor, { TSiteEditorHandle } from "components/sitePage/SiteEditor";
import type { TSourceMode } from "./editorModes";
import { SOURCES, TSourceContent } from "./sources";
import SourceView from "./SourceView";
import style from "./editorModes.module.scss";

/** 고치는 칸에서 지금 내용을 받는 손잡이. 읽기만 하는 칸이면 비어 있다. */
export type TSourceHandle = { read: () => Promise<TSourceContent> } & Partial<Pick<TDeckEditorHandle, "text" | "insertDraft">> &
  Partial<Pick<TSheetEditorHandle, "view" | "insertSheetDraft">>;

type Props = {
  mode: TSourceMode;
  /** 열 내용. 다른 것으로 바뀌면 새로 연다. */
  content: TSourceContent;
  /** 고치는 칸의 높이를 정하는 틀 */
  className: string;
  /** 넓은 화면인가. 시트와 발표는 넓은 화면에서만 고친다. */
  wide: boolean;
  onEdit: () => void;
  /** 고친 뒤 칸이 사라질 때 마지막 내용을 넘긴다 */
  onClose?: (content: TSourceContent) => void;
};

/** 원본을 고치는 칸 */
const SourceEditor = forwardRef<TSourceHandle, Props>(({ mode, content, className, wide, onEdit, onClose }, ref) => {
  const { t } = useTranslation("editor");
  if (SOURCES[mode].wideOnly && !wide) {
    return (
      <>
        <p className={style.narrow}>{t(mode === "slides" ? "slides.wideOnly" : "sheet.wideOnly")}</p>
        {!SOURCES[mode].isBlank(content) && <SourceView mode={mode} content={content} />}
      </>
    );
  }
  return (
    <div className={className}>
      {mode === "sheet" && <SheetEditor ref={ref as Ref<TSheetEditorHandle>} book={content as TBook} onEdit={onEdit} onClose={onClose} />}
      {mode === "slides" && (
        <DeckEditor ref={ref as Ref<TDeckEditorHandle>} file={content as TDeckFile} onEdit={onEdit} onClose={onClose} />
      )}
      {mode === "site" && <SiteEditor ref={ref as Ref<TSiteEditorHandle>} html={content as string} onEdit={onEdit} onClose={onClose} />}
    </div>
  );
});
SourceEditor.displayName = "SourceEditor";

export default SourceEditor;
