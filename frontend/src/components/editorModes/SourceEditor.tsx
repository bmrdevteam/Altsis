import { forwardRef, Ref, useCallback, useRef } from "react";
import i18n from "i18n";
import DeckEditor, { TDeckEditorHandle } from "components/deck/DeckEditor";
import type { TDeckFile } from "components/deck/deckFile";
import HwpEditor, { THwpEditorHandle } from "components/hwp/HwpEditor";
import type { THwpFile } from "components/hwp/hwpFile";
import type { TBook } from "components/sheetBook/book";
import FullscreenBar from "components/editorRibbon/FullscreenBar";
import RibbonButton from "components/editorRibbon/RibbonButton";
import { RibbonHostProvider, useRibbonHost } from "components/editorRibbon/ribbonHost";
import ribbon from "components/editorRibbon/ribbon.module.scss";
import DocBarIcon from "components/markdown/docBarIcons";
import { useEditorFullscreen } from "components/markdown/hooks/useEditorFullscreen";
import SheetEditor, { TSheetEditorHandle } from "components/sheetBook/SheetEditor";
import SiteEditor, { TSiteEditorHandle } from "components/sitePage/SiteEditor";
import type { TSourceMode } from "./editorModes";
import type { TSourceContent } from "./sources";
import useSourceFileTools from "./useSourceFileTools";
import style from "./editorModes.module.scss";

/** 고치는 칸에서 지금 내용을 받는 손잡이. 읽기만 하는 칸이면 비어 있다. */
export type TSourceHandle = { read: () => Promise<TSourceContent>; /** 여는 일이 끝났는가. 없으면 늘 열려 있다. */ opened?: () => boolean; /** 쓰던 것을 멈추지 않고 본 지금 내용. 없으면 read가 그렇다 */ peek?: () => Promise<TSourceContent> } & Partial<Pick<TDeckEditorHandle, "text" | "deckView" | "insertDraft" | "insertPicture">> &
  Partial<Pick<TSheetEditorHandle, "view" | "insertSheetDraft">> &
  Partial<Pick<TSiteEditorHandle, "html" | "rewrite">>;

type Props = {
  mode: TSourceMode;
  /** 열 내용. 다른 것으로 바뀌면 새로 연다. */
  content: TSourceContent;
  /** 고치는 칸의 높이를 정하는 틀 */
  className: string;
  /** 화면을 혼자 쓰는 시트면, 다 열린 뒤 바로 칠 수 있게 초점을 둔다 */
  focusOnOpen?: boolean;
  onEdit: () => void;
  /** 시트의 칸에 치던 글을 버렸다. 그만큼의 onEdit를 없던 일로 친다 */
  onTakeBack?: (edits: number) => void;
  /** 고친 뒤 칸이 사라질 때 마지막 내용을 넘긴다 */
  onClose?: (content: TSourceContent) => void;
};

/** 원본을 고치는 칸. 네 모드가 함께 쓰는 인쇄·내려받기와 전체 화면을 도구 줄에 더한다. */
const SourceEditor = forwardRef<TSourceHandle, Props>(({ mode, content, className, focusOnOpen, onEdit, onTakeBack, onClose }, ref) => {
  const host = useRibbonHost();
  const handle = useRef<TSourceHandle | null>(null);
  const attach = useCallback(
    (next: TSourceHandle | null) => {
      handle.current = next;
      if (typeof ref === "function") ref(next);
      else if (ref) ref.current = next;
    },
    [ref],
  );
  const read = async () => handle.current?.read() ?? content;
  const file = useSourceFileTools({ mode, title: host.title, read });
  // Esc는 칸이나 글 상자 고치기를 그만두는 데 쓰므로 전체 화면은 단추로만 나간다
  const { fullscreen, toggleFullscreen } = useEditorFullscreen({ escape: false });

  const shared = {
    ...host,
    onPrint: file.print,
    file: (
      <>
        {host.file}
        {host.file && <span className={ribbon.line} />}
        {file.tools}
      </>
    ),
    trail: host.expandable && !fullscreen && (
      <RibbonButton icon={<DocBarIcon name="expand" />} label={i18n.t("editor:doc.fullscreen")} onClick={toggleFullscreen} />
    ),
  };
  const editor = { onEdit, onClose };
  return (
    <RibbonHostProvider value={shared}>
      <div className={fullscreen ? `${className} ${style.fullscreen}` : className}>
        {fullscreen && <FullscreenBar title={host.title} onExit={toggleFullscreen} onSave={host.onSave} />}
        {mode === "sheet" && <SheetEditor ref={attach as Ref<TSheetEditorHandle>} book={content as TBook} focusOnOpen={focusOnOpen} onTakeBack={onTakeBack} {...editor} />}
        {mode === "slides" && <DeckEditor ref={attach as Ref<TDeckEditorHandle>} file={content as TDeckFile} {...editor} />}
        {mode === "hwp" && <HwpEditor ref={attach as Ref<THwpEditorHandle>} file={content as THwpFile} {...editor} />}
        {mode === "site" && <SiteEditor ref={attach as Ref<TSiteEditorHandle>} html={content as string} {...editor} />}
      </div>
      {file.layer}
    </RibbonHostProvider>
  );
});
SourceEditor.displayName = "SourceEditor";

export default SourceEditor;
