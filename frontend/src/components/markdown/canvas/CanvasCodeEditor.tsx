import i18n from "i18n";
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
  foldGutter,
  foldKeymap,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language";
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from "@codemirror/autocomplete";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import { tags as t } from "@lezer/highlight";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { javascript } from "@codemirror/lang-javascript";
import style from "../markdown.module.scss";
import { minimalTextChange } from "./canvasModel";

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
  ".cm-foldGutter .cm-gutterElement": {
    padding: "0 4px",
    cursor: "pointer",
  },
  ".cm-foldPlaceholder": {
    backgroundColor: "var(--component-color)",
    border: "1px solid var(--border-default-color)",
    color: "var(--accent-3)",
    padding: "0 4px",
    margin: "0 2px",
  },

  // 찾기·바꾸기(⌘/Ctrl+F) 패널
  ".cm-panels": {
    backgroundColor: "var(--component-color)",
    color: "var(--accent-1)",
  },
  ".cm-panels.cm-panels-top": {
    borderBottom: "1px solid var(--border-default-color)",
  },
  ".cm-search": {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "4px 6px",
    padding: "6px 28px 6px 8px",
    fontSize: "12px",
  },
  ".cm-search br": { flexBasis: "100%", height: 0 },
  ".cm-search label": {
    display: "inline-flex",
    alignItems: "center",
    gap: "3px",
    fontSize: "12px",
    color: "var(--accent-2)",
  },
  ".cm-textfield": {
    height: "24px",
    padding: "0 6px",
    fontSize: "12px",
    color: "var(--accent-1)",
    backgroundColor: "var(--background-color)",
    border: "1px solid var(--border-default-color)",
    borderRadius: "4px",
    outline: "none",
  },
  ".cm-textfield:focus": { borderColor: "var(--primary-color)" },
  ".cm-button": {
    height: "24px",
    padding: "0 8px",
    fontSize: "12px",
    color: "var(--accent-1)",
    backgroundImage: "none",
    backgroundColor: "var(--background-color)",
    border: "1px solid var(--border-default-color)",
    borderRadius: "4px",
    cursor: "pointer",
  },
  ".cm-button:hover": { backgroundColor: "var(--background-hover-color)" },
  ".cm-search [name=close]": {
    color: "var(--accent-3)",
    fontSize: "16px",
    right: "8px",
    top: "4px",
  },
  ".cm-searchMatch": {
    backgroundColor: "var(--status-warning-bg)",
    outline: "1px solid var(--status-warning)",
  },
  ".cm-searchMatch.cm-searchMatch-selected": {
    backgroundColor: "var(--primary-background-color)",
    outline: "1px solid var(--primary-color)",
  },
  ".cm-selectionMatch": { backgroundColor: "var(--background-hover-color)" },

  // 자동완성 목록
  ".cm-tooltip": {
    backgroundColor: "var(--background-color)",
    color: "var(--accent-1)",
    border: "1px solid var(--border-default-color)",
    borderRadius: "6px",
    boxShadow: "0 4px 16px rgba(0, 0, 0, 0.16)",
    overflow: "hidden",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul": {
    fontFamily: MONO_FONT,
    fontSize: "12px",
    maxHeight: "12em",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li, .cm-tooltip.cm-tooltip-autocomplete > ul > li *":
    {
      fontFamily: MONO_FONT,
    },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li": { padding: "2px 8px" },
  ".cm-tooltip-autocomplete ul li[aria-selected]": {
    backgroundColor: "var(--primary-background-color)",
    color: "var(--primary-text-color)",
  },
  ".cm-completionMatchedText": {
    textDecoration: "none",
    fontWeight: "700",
    color: "var(--primary-color)",
  },
  ".cm-completionDetail": { color: "var(--accent-3)", fontStyle: "normal" },
});

/** CodeMirror 기본 문구(찾기 패널·접기)를 화면 언어로. 편집기를 만들 때 부른다. */
const localizedPhrases = () => EditorState.phrases.of({
  Find: i18n.t("editor:cm.find"),
  Replace: i18n.t("editor:cm.replaceWith"),
  next: i18n.t("editor:cm.next"),
  previous: i18n.t("editor:cm.previous"),
  all: i18n.t("editor:cm.all"),
  "match case": i18n.t("editor:cm.matchCase"),
  "by word": i18n.t("editor:cm.byWord"),
  regexp: i18n.t("editor:cm.regexp"),
  replace: i18n.t("editor:cm.replace"),
  "replace all": i18n.t("editor:cm.replaceAll"),
  close: i18n.t("editor:cm.close"),
  "current match": i18n.t("editor:cm.currentMatch"),
  "on line": i18n.t("editor:cm.onLine"),
  "replaced match on line $": i18n.t("editor:cm.replacedOnLine"),
  "replaced $ matches": i18n.t("editor:cm.replacedMatches"),
  "Go to line": i18n.t("editor:cm.goToLine"),
  go: i18n.t("editor:cm.go"),
  "Folded lines": i18n.t("editor:cm.foldedLines"),
  "Unfolded lines": i18n.t("editor:cm.unfoldedLines"),
  to: "~",
  "folded code": i18n.t("editor:cm.foldedCode"),
  unfold: i18n.t("editor:cm.unfold"),
  "Fold line": i18n.t("editor:cm.foldLine"),
  "Unfold line": i18n.t("editor:cm.unfoldLine"),
});

/**
 * 테마 CSS 변수로 칠하는 문법 색. 테마마다 status-* 값이 바뀌므로
 * 다크·고대비·세피아·사용자 테마에서도 배경과 대비가 유지된다.
 */
const canvasHighlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.modifier], color: "var(--primary-color)", fontWeight: "600" },
  { tag: [t.tagName, t.angleBracket], color: "var(--primary-color)" },
  { tag: [t.attributeName, t.propertyName], color: "var(--status-warning-text)" },
  { tag: [t.string, t.special(t.string), t.attributeValue, t.regexp], color: "var(--status-success-text)" },
  { tag: [t.number, t.bool, t.null, t.atom, t.color, t.unit], color: "var(--status-info-text)" },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: "var(--status-info-text)" },
  { tag: [t.className, t.typeName, t.definition(t.variableName)], color: "var(--accent-1)", fontWeight: "600" },
  { tag: [t.comment, t.lineComment, t.blockComment], color: "var(--accent-3)", fontStyle: "italic" },
  { tag: [t.meta, t.documentMeta, t.processingInstruction], color: "var(--accent-3)" },
  { tag: t.invalid, color: "var(--status-error-text)" },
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
          foldGutter(),
          highlightActiveLine(),
          history(),
          indentOnInput(),
          bracketMatching(),
          // 괄호·따옴표 자동 닫기 (HTML 태그 자동 닫기는 html()에 들어 있다)
          closeBrackets(),
          autocompletion(),
          search({ top: true }),
          highlightSelectionMatches(),
          syntaxHighlighting(canvasHighlightStyle),
          localizedPhrases(),
          keymap.of([
            ...closeBracketsKeymap,
            ...completionKeymap,
            ...searchKeymap,
            ...foldKeymap,
            ...defaultKeymap,
            ...historyKeymap,
            indentWithTab,
          ]),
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
    // 바뀐 부분만 갈아 끼워 커서·선택이 그 변경을 따라 움직이게 한다
    // (통째로 바꾸면 선택이 문서 전체로 늘어나 한 번 누르면 다 지워진다).
    view.dispatch({ changes: minimalTextChange(current, value) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
