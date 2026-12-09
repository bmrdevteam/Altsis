import { useEffect, useRef } from "react";
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  type ViewUpdate,
} from "@codemirror/view";
import { EditorState, Compartment } from "@codemirror/state";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { javascript } from "@codemirror/lang-javascript";
import style from "../markdown.module.scss";

export type CanvasCodeLanguage = "html" | "css" | "javascript";

type Props = {
  language: CanvasCodeLanguage;
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
};

export function languageExtension(language: CanvasCodeLanguage) {
  if (language === "css") return css();
  if (language === "javascript") return javascript();
  return html();
}

const MONO_FONT =
  '"SFMono-Regular", ui-monospace, Menlo, Consolas, "Liberation Mono", "D2Coding", monospace';

const canvasEditorTheme = EditorView.theme({
  "&": {
    fontSize: "13px",
    backgroundColor: "var(--background-color)",
    color: "var(--accent-1)",
  },
  ".cm-scroller": {
    overflow: "auto",
    lineHeight: "1.6",
    fontFamily: MONO_FONT,
  },
  // 앱 전역 규칙(body, div, span …{font-family})이 줄·토큰에 직접 붙으므로 다시 지정한다.
  ".cm-content, .cm-content *, .cm-gutters, .cm-gutters *": {
    fontFamily: MONO_FONT,
  },
  ".cm-content": {
    lineHeight: "1.6",
    padding: "8px 0",
  },
  ".cm-line": {
    padding: "0 12px 0 8px",
  },
  ".cm-gutters": {
    backgroundColor: "var(--background-color)",
    color: "var(--accent-4)",
    borderRight: "1px solid var(--border-default-color)",
  },
  ".cm-gutterElement": {
    padding: "0 8px 0 12px",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "var(--background-hover-color)",
    color: "var(--accent-2)",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-activeLine": { backgroundColor: "var(--background-hover-color)" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--accent-1)" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
    {
      backgroundColor: "var(--primary-background-color)",
    },
  ".cm-matchingBracket, &.cm-focused .cm-matchingBracket": {
    backgroundColor: "var(--primary-background-color)",
    outline: "1px solid var(--primary-color)",
  },
});

/**
 * 테마 CSS 변수로 칠하는 문법 색. 테마마다 status-* 값이 바뀌므로
 * 다크·고대비·세피아·사용자 테마에서도 배경과 대비가 유지된다.
 */
const canvasHighlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.modifier], color: "var(--primary-color)", fontWeight: "600" },
  { tag: [t.tagName, t.angleBracket], color: "var(--primary-color)" },
  { tag: [t.attributeName, t.propertyName], color: "var(--status-warning)" },
  { tag: [t.string, t.special(t.string), t.attributeValue, t.regexp], color: "var(--status-success)" },
  { tag: [t.number, t.bool, t.null, t.atom, t.color, t.unit], color: "var(--status-info)" },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: "var(--status-info)" },
  { tag: [t.className, t.typeName, t.definition(t.variableName)], color: "var(--accent-1)", fontWeight: "600" },
  { tag: [t.comment, t.lineComment, t.blockComment], color: "var(--accent-3)", fontStyle: "italic" },
  { tag: [t.meta, t.documentMeta, t.processingInstruction], color: "var(--accent-3)" },
  { tag: t.invalid, color: "var(--status-error)" },
]);

const CanvasCodeEditor = ({ language, value, onChange, ariaLabel }: Props) => {
  const parentRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const langCompartment = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!parentRef.current) return undefined;

    const view = new EditorView({
      parent: parentRef.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          highlightActiveLine(),
          history(),
          indentOnInput(),
          bracketMatching(),
          syntaxHighlighting(canvasHighlightStyle),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          langCompartment.current.of(languageExtension(language)),
          canvasEditorTheme,
          EditorView.updateListener.of((update: ViewUpdate) => {
            if (update.docChanged) {
              onChangeRef.current(update.state.doc.toString());
            }
          }),
        ],
      }),
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // 마운트 시 한 번만 생성. language/value는 아래 effect로 동기화.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: langCompartment.current.reconfigure(languageExtension(language)),
    });
  }, [language]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current === value) return;
    view.dispatch({
      changes: { from: 0, to: current.length, insert: value },
    });
  }, [value, language]);

  return (
    <div
      ref={parentRef}
      className={style.canvasCodeMirror}
      role="textbox"
      aria-label={ariaLabel}
      aria-multiline="true"
    />
  );
};

export default CanvasCodeEditor;
