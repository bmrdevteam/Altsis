import i18n from "i18n";
import { intlLocale } from "i18n/format";
import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import {
  collectHeadings,
  countCharacters,
  type OutlineItem,
} from "./documentOutline";
import { printEditorContent } from "./printEditorContent";
import editorStyle from "./markdown.module.scss";
import WordButton from "./WordButton";
import { usePageView } from "./hooks/usePageView";
import DocBarIcon from "./docBarIcons";
import SelectionCount from "./SelectionCount";
import style from "./editorTools.module.scss";

type Props = {
  editor: Editor;
  /** 인쇄해 PDF로 저장할 때 파일 이름이 되는 제목 */
  title?: string;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  /** 전체 화면에서 보일 「저장」. 화면의 저장 단추가 가려지기 때문이다. */
  onSave?: () => void;
  /** 문서 한 편을 쓰는 편집기면 쪽 보기로 연다. */
  pageViewDefault?: boolean;
  /** 마크다운 창으로 편집 중이면 문서를 읽는 단추(개요·찾기·쪽·인쇄·Word)는 숨긴다 */
  sourceMode?: boolean;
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
    const refresh = ({
      transaction,
    }: {
      transaction: { docChanged: boolean };
    }) => {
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

/**
 * 문서 줄: 서식 줄 위에 놓여 문서 전체에 하는 일을 모은다(개요, 찾기, 쪽 보기, 인쇄, Word, 전체 화면, 저장).
 * 전에는 편집기 맨 아래에 있어 눈에 띄지 않았다.
 */
const DocumentBar = ({
  editor,
  title,
  fullscreen,
  onToggleFullscreen,
  onSave,
  pageViewDefault = false,
  sourceMode = false,
}: Props) => {
  const { headings, characters } = useDocumentFacts(editor);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // 바깥을 누르거나 Esc를 누르면 개요를 닫는다.
  useEffect(() => {
    if (!outlineOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node))
        setOutlineOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // 전체 화면이 같은 Esc로 닫히지 않게 먼저 썼다고 표시한다.
      event.preventDefault();
      setOutlineOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [outlineOpen]);

  const goTo = (item: OutlineItem) => {
    setOutlineOpen(false);
    // 제목 노드 안 첫 자리로 커서를 옮긴다.
    editor
      .chain()
      .setTextSelection(item.pos + 1)
      .scrollIntoView()
      .focus()
      .run();
  };

  const { pageView, togglePageView } = usePageView(editor, pageViewDefault);

  const exitButtons = (
    <>
      <button
        type="button"
        className={style.docBtn}
        onClick={onToggleFullscreen}
      >
        {!fullscreen && <DocBarIcon name="expand" />}
        {i18n.t(fullscreen ? "editor:doc.exit" : "editor:doc.fullscreen")}
      </button>
      {fullscreen && onSave && (
        <button
          type="button"
          className={`${style.docBtn} ${style.docBtnPrimary}`}
          onClick={onSave}
        >
          {i18n.t("editor:c.save")}
        </button>
      )}
    </>
  );

  const docTitle =
    fullscreen && title?.trim() ? (
      <strong className={style.docTitle}>{title}</strong>
    ) : null;

  if (sourceMode) {
    return (
      <div className={style.docBar}>
        {docTitle}
        <span className={style.footerSpacer} />
        {exitButtons}
      </div>
    );
  }

  return (
    <div className={style.docBar} ref={rootRef}>
      {docTitle}
      <span className={style.charCount} aria-label={i18n.t(characters === 1 ? "editor:doc.charCountAriaOne" : "editor:doc.charCountAriaMany", { n: characters })}>
        {i18n.t(characters === 1 ? "editor:doc.charsOne" : "editor:doc.charsMany", { n: characters.toLocaleString(intlLocale()) })}
      </span>
      <SelectionCount editor={editor} />
      <span className={style.footerSpacer} />
      <button
        type="button"
        className={style.docBtn}
        disabled={headings.length === 0}
        aria-expanded={outlineOpen}
        aria-haspopup="true"
        onClick={() => setOutlineOpen((open) => !open)}
      >
        <DocBarIcon name="outline" />
        {i18n.t("editor:doc.outline")}
      </button>
      <button
        type="button"
        className={style.docBtn}
        title="Ctrl+F"
        onClick={() => editor.commands.openFind()}
      >
        <DocBarIcon name="find" />
        {i18n.t("editor:find.find")}
      </button>
      <button
        type="button"
        className={`${style.docBtn} ${style.pageViewBtn}`}
        aria-pressed={pageView}
        onClick={togglePageView}
        title={i18n.t("editor:doc.pageViewTitle")}
      >
        <DocBarIcon name="page" />{i18n.t("editor:doc.page")}
      </button>
      <button
        type="button"
        className={style.docBtn}
        onClick={() =>
          printEditorContent(editor.view.dom, {
            title,
            frameClass: `${editorStyle.editor} ${style.printFrame}`,
            surfaceClass: editorStyle.tiptapContent,
          })
        }
      >
        <DocBarIcon name="print" />
        {i18n.t("editor:doc.print")}
      </button>
      <WordButton editor={editor} title={title} />
      <span className={style.docBarDivider} aria-hidden="true" />
      {exitButtons}
      {outlineOpen && headings.length > 0 && (
        <nav className={style.outline} aria-label={i18n.t("editor:doc.outline")}>
          {headings.map((item) => (
            <button
              key={`${item.pos}-${item.text}`}
              type="button"
              className={style.outlineItem}
              style={{ paddingLeft: 8 + (Math.min(item.level, 4) - 1) * 12 }}
              title={item.text}
              onClick={() => goTo(item)}
            >
              {item.text}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
};

export default DocumentBar;
