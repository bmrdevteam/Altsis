import i18n from "i18n";
import { useEffect, useMemo, useState, type MutableRefObject } from "react";
import style from "../markdown.module.scss";
import CanvasCodeEditor from "./CanvasCodeEditor";
import {
  applyCanvasTitle,
  CANVAS_HTML_STARTER,
  CANVAS_MAX_BYTES,
  canvasByteSize,
  DEFAULT_CANVAS_HEIGHT,
  flattenCanvasToHtml,
  payloadFromAttrs,
  titleFromHtml,
} from "./canvasModel";

export type CanvasEditorSubmit = {
  embedType: "code";
  title?: string;
  html: string;
  height: number;
};

type Props = {
  onSubmit: (value: CanvasEditorSubmit) => void;
  /** 입력이 멈추면(400ms) 문서에 반영할 값 */
  onLiveChange?: (value: CanvasEditorSubmit) => void;
  /**
   * 매 렌더마다 최신 값을 채운다(용량 초과면 null). 편집을 닫을 때
   * 아직 반영되지 않은 마지막 입력을 부모가 꺼내 쓰는 용도.
   */
  draftRef?: MutableRefObject<CanvasEditorSubmit | null>;
  initial?: {
    embedType?: "code" | "url";
    title?: string;
    html?: string;
    css?: string;
    javascript?: string;
    content?: string;
    height?: number;
  };
};

/** 제목·HTML로 문서에 반영할 값과 용량을 계산한다. */
function buildDraft(title: string, html: string, height: number) {
  const trimmed = title.trim();
  const assembled = flattenCanvasToHtml({
    v: 1,
    ...(trimmed ? { title: trimmed } : {}),
    html,
    css: "",
    javascript: "",
  });
  const size = canvasByteSize(assembled);
  const submit: CanvasEditorSubmit = {
    embedType: "code",
    title: trimmed || undefined,
    html: assembled,
    height,
  };
  return { submit, size, tooLarge: size > CANVAS_MAX_BYTES };
}

const CanvasEditor = ({ onSubmit, onLiveChange, draftRef, initial }: Props) => {
  // 처음 한 번만 계산한다. 부모가 입력마다 다시 그려도 문서 전체를 다시 파싱하지 않게.
  const [start] = useState(() => {
    const payload = initial
      ? payloadFromAttrs(initial)
      : { v: 1 as const, html: CANVAS_HTML_STARTER, css: "", javascript: "" };
    const startHtml = flattenCanvasToHtml(payload).trim() || CANVAS_HTML_STARTER;
    return { html: startHtml, title: payload.title || titleFromHtml(startHtml) };
  });

  const [title, setTitle] = useState(start.title);
  const [html, setHtml] = useState(start.html);
  const [error, setError] = useState("");

  const height = initial?.height ?? DEFAULT_CANVAS_HEIGHT;
  const draft = useMemo(() => buildDraft(title, html, height), [title, html, height]);
  const codeSize = draft.size;
  const isTooLarge = draft.tooLarge;
  const toSubmit = () => draft.submit;

  /** 입력 즉시(다시 그리기 전에도) 부모가 마지막 값을 꺼낼 수 있게 채운다. */
  const syncDraft = (nextTitle: string, nextHtml: string) => {
    if (!draftRef) return;
    const next = buildDraft(nextTitle, nextHtml, height);
    draftRef.current = next.tooLarge ? null : next.submit;
  };
  if (draftRef) draftRef.current = isTooLarge ? null : draft.submit;

  useEffect(() => {
    if (!onLiveChange || isTooLarge) return undefined;
    const timer = window.setTimeout(() => {
      onLiveChange(draft.submit);
    }, 400);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, isTooLarge]);

  const handleSubmit = () => {
    if (isTooLarge) {
      setError(
        i18n.t("editor:canvas.tooLargeKb", { kb: (codeSize / 1024).toFixed(1) })
      );
      return;
    }
    setError("");
    onSubmit(toSubmit());
  };

  const handleTitleChange = (next: string) => {
    const nextHtml = applyCanvasTitle(html, next);
    setTitle(next);
    setHtml(nextHtml);
    syncDraft(next, nextHtml);
  };

  return (
    <div className={style.canvasEditor}>
      <div className={style.canvasEditorHeader}>
        <input
          type="text"
          className={style.canvasTitleInput}
          value={title}
          onChange={(e) => handleTitleChange(e.target.value)}
          placeholder={i18n.t("editor:canvas.titlePlaceholder")}
          aria-label={i18n.t("editor:canvas.titleAria")}
        />
        <button
          type="button"
          className={style.canvasEditorDoneBtn}
          onClick={handleSubmit}
          disabled={isTooLarge}
          title={i18n.t("editor:canvas.doneTitle")}
        >
          {i18n.t("editor:c.done")}
        </button>
      </div>
      <div className={style.canvasEditorCode}>
        <CanvasCodeEditor
          language="html"
          value={html}
          onChange={(next) => {
            setHtml(next);
            syncDraft(title, next);
            if (error) setError("");
          }}
          ariaLabel={i18n.t("editor:embed.code")}
        />
      </div>
      <div className={style.canvasEditorFooter} aria-live="polite">
        {error || isTooLarge ? (
          <span className={style.embedError}>
            {error || i18n.t("editor:canvas.overLimit")}
          </span>
        ) : (
          <span>{i18n.t("editor:canvas.liveHint")}</span>
        )}
        <span className={isTooLarge ? style.embedError : undefined}>
          {(codeSize / 1024).toFixed(1)}KB / 100KB
        </span>
      </div>
    </div>
  );
};

export default CanvasEditor;
