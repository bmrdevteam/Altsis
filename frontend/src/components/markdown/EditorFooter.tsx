import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import {
  collectHeadings,
  countCharacters,
  type OutlineItem,
} from "./documentOutline";
import { printEditorContent } from "./printEditorContent";
import editorStyle from "./markdown.module.scss";
import { useAlterOptional } from "contexts/alterContext";
import WordButton from "./WordButton";
import { usePageView } from "./hooks/usePageView";
import SelectionCount from "./SelectionCount";
import style from "./editorTools.module.scss";

type Props = {
  editor: Editor;
  /** 인쇄해 PDF로 저장할 때 파일 이름이 되는 제목 */
  title?: string;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  /** 마크다운 창으로 편집 중이면 문서를 읽는 단추(개요·찾기·글자 수·인쇄)는 숨긴다 */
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

/** 편집기 아래 줄: 개요, 찾기, 글자 수, 인쇄, 전체 화면. */
const EditorFooter = ({
  editor,
  title,
  fullscreen,
  onToggleFullscreen,
  sourceMode = false,
}: Props) => {
  const { headings, characters } = useDocumentFacts(editor);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // 바깥을 누르거나 Esc를 누르면 개요를 닫는다.
  useEffect(() => {
    if (!outlineOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOutlineOpen(false);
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
    editor.chain().setTextSelection(item.pos + 1).scrollIntoView().focus().run();
  };

  const { pageView, togglePageView } = usePageView(editor);

  // 전체 화면에서는 상단 메뉴가 가려 Alter를 열 단추가 없다. 아래 줄에서 열고 닫는다.
  const alter = useAlterOptional();
  const alterButton =
    fullscreen && alter ? (
      <button
        type="button"
        className={style.toolBtn}
        aria-pressed={alter.isOpen}
        onClick={alter.toggle}
      >
        Alter
      </button>
    ) : null;

  const fullscreenButton = (
    <button
      type="button"
      className={`${style.toolBtn} ${style.toolBtnPlain}`}
      aria-pressed={fullscreen}
      onClick={onToggleFullscreen}
    >
      {fullscreen ? "나가기" : "전체 화면"}
    </button>
  );

  if (sourceMode) {
    return (
      <div className={style.footer}>
        <span className={style.footerSpacer} />
        {alterButton}
        {fullscreenButton}
      </div>
    );
  }

  return (
    <div className={style.footer} ref={rootRef}>
      <button
        type="button"
        className={`${style.toolBtn} ${style.toolBtnPlain}`}
        disabled={headings.length === 0}
        aria-expanded={outlineOpen}
        aria-haspopup="true"
        onClick={() => setOutlineOpen((open) => !open)}
      >
        개요
      </button>
      <button
        type="button"
        className={`${style.toolBtn} ${style.toolBtnPlain}`}
        title="Ctrl+F"
        onClick={() => editor.commands.openFind()}
      >
        찾기
      </button>
      <span className={style.footerSpacer} />
      <SelectionCount editor={editor} />
      <span className={style.charCount} aria-label={`글자 수 ${characters}`}>
        {characters.toLocaleString("ko-KR")}자
      </span>
      <button
        type="button"
        className={`${style.toolBtn} ${style.toolBtnPlain} ${style.pageViewBtn}`}
        aria-pressed={pageView}
        onClick={togglePageView}
        title="종이(A4) 너비로 보기"
      >
        쪽
      </button>
      <button
        type="button"
        className={`${style.toolBtn} ${style.toolBtnPlain}`}
        onClick={() =>
          printEditorContent(editor.view.dom, {
            title,
            frameClass: `${editorStyle.editor} ${style.printFrame}`,
            surfaceClass: editorStyle.tiptapContent,
          })
        }
      >
        인쇄
      </button>
      <WordButton editor={editor} title={title} />
      {alterButton}
      {fullscreenButton}
      {outlineOpen && headings.length > 0 && (
        <nav className={style.outline} aria-label="개요">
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

export default EditorFooter;
