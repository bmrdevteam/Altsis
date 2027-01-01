import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import { getHTMLFromFragment, type AnyExtension } from "@tiptap/core";
import { Fragment, Slice, type ResolvedPos } from "@tiptap/pm/model";
import StarterKit from "@tiptap/starter-kit";
import Paragraph from "@tiptap/extension-paragraph";
import Placeholder from "@tiptap/extension-placeholder";
import Color from "@tiptap/extension-color";
import DOMPurify from "dompurify";
import { StyledTextStyle } from "components/markdown/extensions/styledTextStyle";
import { placeCaretAtEnd } from "../functions/caret";
import style from "../editor.module.scss";
import {
  isSupportedRichHtml,
  joinRichLines,
  pastedTablesToLines,
  pastedTextLines,
  prepareRichHtml,
} from "./richTextHtml";
import {
  releaseRichTextEditor,
  setActiveRichTextEditor,
} from "./richTextCommands";

type Props = {
  /** 저장된 값(HTML). 형식은 예전과 같다. */
  html: string;
  editable: boolean;
  /** 실행 취소·불러오기처럼 바깥에서 값을 바꿨다는 표시. 쓰는 중이어도 이때는 값을 다시 넣는다. */
  externalRevision: number;
  onChange: (html: string) => void;
  onBlur: () => void;
  className?: string;
  wrapperStyle?: React.CSSProperties;
  placeholder?: string;
};

/** 줄 요소 div도 문단으로 읽는다(브라우저 입력이 줄을 div로 남겼다). */
const LineParagraph = Paragraph.extend({
  parseHTML() {
    return [{ tag: "p" }, { tag: "div" }];
  },
});

const createExtensions = (placeholder?: string): AnyExtension[] => [
  StarterKit.configure({
    paragraph: false,
    heading: false,
    blockquote: false,
    bulletList: false,
    orderedList: false,
    listItem: false,
    listKeymap: false,
    codeBlock: false,
    code: false,
    horizontalRule: false,
    link: false,
    dropcursor: false,
    trailingNode: false,
    // 실행 취소는 양식 에디터의 것 하나만 쓴다(useEditorStore의 스냅샷).
    undoRedo: false,
  }),
  LineParagraph,
  StyledTextStyle,
  Color,
  ...(placeholder ? [Placeholder.configure({ placeholder })] : []),
];

/** 붙여넣은 글자를 줄마다 문단으로. 기본 동작은 이어진 줄바꿈을 하나로 봐서 빈 줄이 사라진다. */
const pastedTextSlice = (text: string, $context: ResolvedPos): Slice => {
  const { schema } = $context.doc.type;
  const marks = $context.marks();
  const lines = pastedTextLines(text).map((line) =>
    schema.nodes.paragraph.create(null, line ? schema.text(line, marks) : null)
  );
  return new Slice(Fragment.from(lines), 1, 1);
};

type FieldProps = Props & { onUnsupported?: () => void };

/** 새 입력기: 글 에디터와 같은 엔진. 값은 줄마다의 HTML을 `<br>`로 이은 문자열로 내보낸다. */
const TiptapField = ({
  html,
  editable,
  externalRevision,
  onChange,
  onBlur,
  className,
  wrapperStyle,
  placeholder,
}: FieldProps) => {
  const lastHtmlRef = useRef(html);
  const lastRevisionRef = useRef(externalRevision);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onBlurRef = useRef(onBlur);
  onBlurRef.current = onBlur;

  const editor = useEditor({
    extensions: createExtensions(placeholder),
    content: prepareRichHtml(html),
    editable,
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        class: [style.rich_text, className].filter(Boolean).join(" "),
      },
      transformPastedHTML: pastedTablesToLines,
      clipboardTextParser: pastedTextSlice,
    },
    // 서식 단추가 「지금 쓰는 칸」을 알 수 있게, 칸에 들어오거나 선택을 바꿀 때 기억한다.
    onFocus: ({ editor: ed }) => setActiveRichTextEditor(ed),
    onSelectionUpdate: ({ editor: ed }) => setActiveRichTextEditor(ed),
    onBlur: () => onBlurRef.current(),
    onUpdate: ({ editor: ed, transaction }) => {
      if (!transaction.docChanged) return;
      const lines: string[] = [];
      ed.state.doc.forEach((line) => {
        lines.push(getHTMLFromFragment(line.content, ed.schema));
      });
      const next = joinRichLines(lines);
      lastHtmlRef.current = next;
      onChangeRef.current(next);
    },
  });

  useEffect(() => {
    if (!editor) return;
    return () => releaseRichTextEditor(editor);
  }, [editor]);

  useEffect(() => {
    if (editor && editor.isEditable !== editable) editor.setEditable(editable, false);
  }, [editor, editable]);

  // 바깥에서 바뀐 값을 넣는다. 쓰는 중에는 커서가 튀지 않게 두되, 실행 취소·불러오기는 이긴다.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const forced = lastRevisionRef.current !== externalRevision;
    lastRevisionRef.current = externalRevision;
    if (lastHtmlRef.current === html) return;
    if (editor.isFocused && !forced) return;
    lastHtmlRef.current = html;
    editor.commands.setContent(prepareRichHtml(html), { emitUpdate: false });
  }, [editor, html, externalRevision]);

  return <EditorContent editor={editor} style={{ fontFamily: "inherit", ...wrapperStyle }} />;
};

/**
 * 예전 입력 방식(contentEditable). 새 입력기가 담지 못하는 내용이 든 값은 여기서 연다.
 * 값을 한 글자도 바꾸지 않고 그대로 두기 위해서다.
 */
const LegacyField = ({
  html,
  editable,
  externalRevision,
  onChange,
  onBlur,
  className,
  wrapperStyle,
  placeholder,
}: Props) => {
  const contentRef = useRef<HTMLDivElement>(null);
  const lastTextRef = useRef("");
  const lastRevisionRef = useRef(externalRevision);

  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const isFocused = document.activeElement === el;
    const forced = lastRevisionRef.current !== externalRevision;
    lastRevisionRef.current = externalRevision;
    if (lastTextRef.current === html) return;
    if (isFocused && !forced) return;
    el.innerHTML = DOMPurify.sanitize(html);
    lastTextRef.current = html;
    if (isFocused) placeCaretAtEnd(el);
  }, [html, externalRevision]);

  return (
    <div
      ref={contentRef}
      data-legacy-rich-text=""
      className={className}
      style={wrapperStyle}
      placeholder={placeholder}
      contentEditable={editable}
      suppressContentEditableWarning
      onInput={(event) => {
        const next = event.currentTarget.innerHTML;
        lastTextRef.current = next;
        onChange(next);
      }}
      onBlur={onBlur}
    />
  );
};

/**
 * 양식 에디터의 글 칸. 문단 블록과 표 칸이 함께 쓴다.
 * 값이 새 입력기로 담을 수 있는 서식만 들었으면 새 입력기로, 아니면 예전 방식으로 연다.
 * 어느 쪽으로 열지는 처음 그릴 때와, 이 칸에서 쓴 것이 아닌 값이 들어올 때(실행 취소, 줄 넣고 빼기)만 다시 정한다.
 */
const RichTextField = (props: Props) => {
  const [supported, setSupported] = useState(() => isSupportedRichHtml(props.html));
  const ownHtmlRef = useRef(props.html);
  if (ownHtmlRef.current !== props.html) {
    ownHtmlRef.current = props.html;
    const next = isSupportedRichHtml(props.html);
    if (next !== supported) setSupported(next);
  }
  const handleChange = (html: string) => {
    ownHtmlRef.current = html;
    props.onChange(html);
  };
  const Field = supported ? TiptapField : LegacyField;
  return <Field {...props} onChange={handleChange} />;
};

export default React.memo(RichTextField);
