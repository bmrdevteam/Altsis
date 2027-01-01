import i18n from "i18n";
import { intlLocale } from "i18n/format";
import { useEffect, useMemo, useState } from "react";
import type { Editor } from "@tiptap/react";
import FullscreenBar from "components/editorRibbon/FullscreenBar";
import Ribbon, { TRibbonTab } from "components/editorRibbon/Ribbon";
import RibbonButton from "components/editorRibbon/RibbonButton";
import { useRibbonHost } from "components/editorRibbon/ribbonHost";
import RibbonPopup from "components/editorRibbon/RibbonPopup";
import useRibbonTab from "components/editorRibbon/useRibbonTab";
import ribbon from "components/editorRibbon/ribbon.module.scss";
import useVoiceDocument from "components/voice/useVoiceDocument";
import DocBarIcon from "./docBarIcons";
import { collectHeadings, countCharacters, type OutlineItem } from "./documentOutline";
import { editorContextOf } from "./editorContext";
import { useEditorChromeTick } from "./hooks/useEditorChromeTick";
import { usePageView } from "./hooks/usePageView";
import ImageToolbar from "./ImageToolbar";
import InsertTools, { type ExtraTool, type InsertActions } from "./InsertTools";
import { printEditorContent } from "./printEditorContent";
import PageSetupForm from "./PageSetupForm";
import SelectionCount from "./SelectionCount";
import TableToolbar from "./TableToolbar";
import TipTapToolbar from "./TipTapToolbar";
import ViewTools from "./ViewTools";
import { voiceTarget } from "./voiceWriting";
import WordButton from "./WordButton";
import editorStyle from "./markdown.module.scss";
import style from "./editorTools.module.scss";

type Props = {
  editor: Editor;
  /** 인쇄해 PDF로 저장할 때 파일 이름이 되는 제목 */
  title?: string;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  /** 문서 한 편을 쓰는 편집기면 쪽 보기로 연다. */
  pageViewDefault?: boolean;
  /** 마크다운 창으로 편집 중인가. 그때는 글자를 고치는 도구를 쓸 수 없다. */
  sourceMode: boolean;
  onSourceMode: () => void;
  insert: InsertActions;
  /** 표 크기를 고르는 창. 슬래시 명령도 연다. */
  tableOpen: boolean;
  onTableOpen: (open: boolean) => void;
  mention: boolean;
  extras?: ExtraTool[];
  /** 말로 쓰기를 둔다 */
  voice?: boolean;
};

type DocumentFacts = { headings: OutlineItem[]; characters: number };

const readFacts = (editor: Editor): DocumentFacts => ({
  headings: collectHeadings(editor.state.doc),
  characters: countCharacters(editor.state.doc),
});

/** 문서가 바뀔 때만 개요와 글자 수를 다시 읽는다(커서 이동에는 반응하지 않는다). */
const useDocumentFacts = (editor: Editor): DocumentFacts => {
  const [facts, setFacts] = useState<DocumentFacts>(() => readFacts(editor));
  useEffect(() => {
    const refresh = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      if (transaction.docChanged) setFacts(readFacts(editor));
    };
    setFacts(readFacts(editor));
    editor.on("transaction", refresh);
    return () => {
      editor.off("transaction", refresh);
    };
  }, [editor]);
  return facts;
};

/** 글 에디터의 도구 줄. 전체 화면이면 그 위에 제목과 「나가기」·「저장」을 둔다. */
const EditorRibbon = ({
  editor,
  title: givenTitle,
  fullscreen,
  onToggleFullscreen,
  pageViewDefault = false,
  sourceMode,
  onSourceMode,
  insert,
  tableOpen,
  onTableOpen,
  mention,
  extras,
  voice = false,
}: Props) => {
  useEditorChromeTick(editor);
  const host = useRibbonHost();
  const title = givenTitle ?? host.title;
  const { headings, characters } = useDocumentFacts(editor);
  const { pageView, togglePageView } = usePageView(editor, pageViewDefault);
  const [tab, setTab] = useRibbonTab(editorContextOf(editor));
  const target = useMemo(() => voiceTarget(editor), [editor]);
  const speaking = useVoiceDocument({ target, on: voice && !sourceMode });
  // 표 크기 창은 「삽입」에 있다
  useEffect(() => {
    if (tableOpen) setTab("insert");
  }, [tableOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const fullscreenButton = !fullscreen && (
    <RibbonButton icon={<DocBarIcon name="expand" />} label={i18n.t("editor:doc.fullscreen")} onClick={onToggleFullscreen} />
  );
  const print = () =>
    printEditorContent(editor.view.dom, {
      title,
      frameClass: `${editorStyle.editor} ${style.printFrame}`,
      surfaceClass: editorStyle.tiptapContent,
    });

  const writing: TRibbonTab[] = [
    { id: "home", label: i18n.t("editor:ribbon.home"), tools: <TipTapToolbar editor={editor} /> },
    {
      id: "insert",
      label: i18n.t("editor:ribbon.insert"),
      tools: <InsertTools editor={editor} actions={insert} tableOpen={tableOpen} onTableOpen={onTableOpen} mention={mention} extras={extras} />,
    },
    ...(host.design ? [{ id: "design", label: i18n.t("editor:ribbon.design"), tools: host.design }] : []),
  ];
  const context = sourceMode ? null : editorContextOf(editor);
  const tabs: TRibbonTab[] = [
    ...(sourceMode ? [] : writing),
    {
      id: "view",
      label: i18n.t("editor:ribbon.view"),
      tools: (
        <ViewTools
          editor={editor}
          headings={headings}
          sourceMode={sourceMode}
          onSourceMode={onSourceMode}
          pageView={pageView}
          onPageView={togglePageView}
          fullscreen={pageViewDefault && fullscreenButton}
        />
      ),
    },
    {
      id: "file",
      label: i18n.t("editor:ribbon.file"),
      tools: (
        <>
          {host.file}
          {!sourceMode && (
            <>
              {host.file && <span className={ribbon.line} />}
              <RibbonButton icon={<DocBarIcon name="print" />} label={i18n.t("editor:doc.print")} onClick={print} />
              <WordButton editor={editor} title={title} />
              <RibbonPopup icon="pageSetup" label={i18n.t("editor:paper.name")} width={270}>
                {() => <PageSetupForm editor={editor} />}
              </RibbonPopup>
            </>
          )}
        </>
      ),
    },
    ...(context === "table" ? [{ id: "table", label: i18n.t("editor:c.table"), tools: <TableToolbar editor={editor} />, context: true }] : []),
    ...(context === "image" ? [{ id: "image", label: i18n.t("editor:c.image"), tools: <ImageToolbar editor={editor} />, context: true }] : []),
  ];
  const many = characters === 1 ? "One" : "Many";

  return (
    <>
      {fullscreen && <FullscreenBar title={title} onExit={onToggleFullscreen} onSave={host.onSave} />}
      <Ribbon
        tabs={sourceMode && !host.file ? tabs.filter(({ id }) => id !== "file") : tabs}
        tab={tab}
        onTab={setTab}
        undo={{ can: !sourceMode && editor.can().undo(), run: () => editor.chain().focus().undo().run() }}
        redo={{ can: !sourceMode && editor.can().redo(), run: () => editor.chain().focus().redo().run() }}
        open={tableOpen}
        trail={
          <>
            {!sourceMode && (
              <span className={ribbon.note}>
                <SelectionCount editor={editor} />{" "}
                <span aria-label={i18n.t(`editor:doc.charCountAria${many}`, { n: characters })}>{i18n.t(`editor:doc.chars${many}`, { n: characters.toLocaleString(intlLocale()) })}</span>
              </span>
            )}
            {!pageViewDefault && fullscreenButton}
            {speaking.button}
          </>
        }
      />
      {speaking.strip}
    </>
  );
};

export default EditorRibbon;
