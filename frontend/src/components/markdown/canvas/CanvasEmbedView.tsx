import i18n from "i18n"; import type { EditorKey } from "../editorKey";
import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import CanvasEditor, { type CanvasEditorSubmit } from "./CanvasEditor";
import EmbedFullscreenOverlay from "./EmbedFullscreenOverlay";
import { canvasFullscreenPanes } from "./canvasFullscreenPanes";
import { useCanvasAutoHeight } from "./useCanvasAutoHeight";
import { lockEmbedDoc } from "./sandboxCsp";
import {
  CANVAS_AUTO_MAX_HEIGHT,
  CANVAS_EDITING_MIN_HEIGHT,
  CANVAS_HEIGHT_AUTO,
  CANVAS_HEIGHT_PRESETS,
  CANVAS_IFRAME_SANDBOX,
  CANVAS_MIN_HEIGHT,
  DEFAULT_CANVAS_HEIGHT,
  effectiveCanvasHeight,
  injectCanvasErrorReporter,
  injectCanvasSizeReporter,
  isAutoCanvasHeight,
  normalizeEmbedCodeAttrs,
  canvasRestoreScrollMessage,
  parseCanvasFrameSignal,
  parseCanvasReport,
  type CanvasReportLevel,
  srcDocFromCodeAttrs,
  type HtmlEmbedAttrs,
} from "./canvasModel";
import {
  ConsoleIcon,
  CopyIcon,
  DeleteIcon,
  EditIcon,
  FullscreenIcon,
  MoreIcon,
  PreviewIcon,
  RunIcon,
} from "./embedIcons";

/** 이 속성이 붙은 영역의 이벤트는 ProseMirror가 처리하지 않는다 (htmlEmbed stopEvent). */
export const EMBED_STOP_ATTR = "data-embed-stop";

const MAX_ERRORS = 50;
const MAX_LOGS = 200;

type ConsoleEntry = { id: number; level: CanvasReportLevel; text: string; count: number };

const LEVEL_LABEL: Record<CanvasReportLevel, EditorKey> = {
  log: "editor:canvas.level.log",
  info: "editor:canvas.level.info",
  warn: "editor:canvas.level.warn",
  error: "editor:canvas.level.error",
  debug: "editor:canvas.level.debug",
  network: "editor:canvas.level.network",
};
const KEY_STEP = 20;
const KEY_STEP_LARGE = 100;

type ToolbarButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  /** 켜짐 상태 강조 (aria-pressed는 따로 넘긴다) */
  on?: boolean;
  children: ReactNode;
};

const ToolbarButton = forwardRef<HTMLButtonElement, ToolbarButtonProps>(
  ({ label, on, className, children, onClick, ...rest }, ref) => (
    <button
      ref={ref}
      type="button"
      className={["embed-toolbar-btn", "embed-toolbar-icon", on && "is-on", className]
        .filter(Boolean)
        .join(" ")}
      title={label}
      aria-label={label}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </button>
  )
);
ToolbarButton.displayName = "ToolbarButton";

/** TipTap htmlEmbed 노드 뷰: 툴바·인라인 코드 편집기·미리보기·높이 조절·전체화면 */
const CanvasEmbedView = ({
  node,
  editor,
  getPos,
  selected,
  deleteNode,
}: NodeViewProps) => {
  const attrs = node.attrs as HtmlEmbedAttrs;
  const isCode = attrs.embedType !== "url";
  const editable = editor.isEditable;
  const editing = editable && isCode && Boolean(attrs.editing);
  const label = attrs.title?.trim() || i18n.t(isCode ? "editor:c.canvas" : "editor:canvas.embed");
  const shownHeight = effectiveCanvasHeight(attrs.height);
  /** 내용에 맞춤(```html-app:auto```): 미리보기가 알려 주는 내용 높이를 따른다. */
  const autoHeight = isCode && isAutoCanvasHeight(attrs.height);

  const [previewVisible, setPreviewVisible] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [placeholderHeight, setPlaceholderHeight] = useState<number | null>(null);
  const [urlOverlay, setUrlOverlay] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [autoRun, setAutoRun] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);
  const [errorsDismissed, setErrorsDismissed] = useState(false);
  const [logs, setLogs] = useState<ConsoleEntry[]>([]);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const logIdRef = useRef(0);
  const consoleListRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  /** 미리보기의 마지막 스크롤 위치. 다시 실행·전체화면 전환으로 다시 로드돼도 되돌린다. */
  const previewScrollRef = useRef({ x: 0, y: 0 });
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const [heightDraft, setHeightDraft] = useState<string | null>(null);

  const frameRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const draftRef = useRef<CanvasEditorSubmit | null>(null);
  const dragRef = useRef<{ pointerId: number; startY: number; startHeight: number } | null>(
    null
  );

  /**
   * 틀은 이 host에 포털로 그리고, host 자체를 본문 자리 ↔ document.body로 옮긴다.
   * React 트리를 그대로 두므로 전체화면을 오가도 코드 편집기(실행 취소 기록 포함)가 유지된다.
   */
  const [host] = useState(() => {
    const el = document.createElement("div");
    el.className = "embed-host";
    return el;
  });

  // ── 문서 쓰기 ──────────────────────────────────────────────
  const setAttrs = useCallback(
    (next: Partial<HtmlEmbedAttrs>) => {
      const pos = getPos();
      if (typeof pos !== "number") return;
      const current = editor.state.doc.nodeAt(pos);
      if (!current || current.type.name !== "htmlEmbed") return;
      editor.view.dispatch(
        editor.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, ...next })
      );
    },
    [editor, getPos]
  );

  const applyCode = useCallback(
    (value: CanvasEditorSubmit) => {
      const pos = getPos();
      if (typeof pos !== "number") return;
      const current = editor.state.doc.nodeAt(pos);
      if (!current || current.type.name !== "htmlEmbed") return;
      const code = normalizeEmbedCodeAttrs({
        title: value.title,
        html: value.html,
        height: current.attrs.height,
      });
      if (
        code.html === current.attrs.html &&
        (code.title || "") === (current.attrs.title || "")
      ) {
        return;
      }
      setAttrs({ ...code, title: code.title || "" });
    },
    [editor, getPos, setAttrs]
  );

  const setEditing = (on: boolean) => {
    // 입력 직후(디바운스 전)에 닫아도 마지막 입력을 잃지 않는다.
    if (!on && draftRef.current) applyCode(draftRef.current);
    setAttrs({ editing: on });
  };

  const updateHeight = (next: number) => {
    setAttrs({ height: Math.max(CANVAS_MIN_HEIGHT, Math.round(next)) });
  };

  // ── 미리보기 실행 ──────────────────────────────────────────
  const liveSrcDoc = useMemo(
    () => (isCode ? srcDocFromCodeAttrs(attrs) : ""),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isCode, attrs.html, attrs.css, attrs.javascript, attrs.content, attrs.title]
  );
  const [ranSrcDoc, setRanSrcDoc] = useState(liveSrcDoc);
  const [runNonce, setRunNonce] = useState(0);

  useEffect(() => {
    if (autoRun || !editing) setRanSrcDoc(liveSrcDoc);
  }, [liveSrcDoc, autoRun, editing]);

  const pendingRun = isCode && ranSrcDoc !== liveSrcDoc;
  // 오류 보고 스크립트는 편집 가능한 문서의 미리보기에만 넣는다 (저장값에는 없음).
  const frameSrcDoc = useMemo(() => {
    const doc = editable ? injectCanvasErrorReporter(ranSrcDoc) : ranSrcDoc;
    return lockEmbedDoc(autoHeight ? injectCanvasSizeReporter(doc) : doc);
  }, [editable, autoHeight, ranSrcDoc]);

  const measured = useCanvasAutoHeight(iframeRef, autoHeight, `${runNonce}:${frameSrcDoc}`);
  /** 지금 그릴 캔버스 높이(편집 중 최소 높이 적용 전) */
  const baseHeight = autoHeight ? measured.height ?? DEFAULT_CANVAS_HEIGHT : shownHeight;

  const run = () => {
    setRanSrcDoc(liveSrcDoc);
    setRunNonce((n) => n + 1); // key가 바뀌어 같은 코드도 처음부터 다시 실행
  };

  useEffect(() => {
    setErrors([]);
    setErrorsDismissed(false);
    setLogs([]);
    stickToBottomRef.current = true;
  }, [frameSrcDoc, runNonce]);

  useEffect(() => {
    if (!editable || !isCode) return undefined;
    const onMessage = (e: MessageEvent) => {
      const frameWindow = iframeRef.current?.contentWindow;
      if (!frameWindow || e.source !== frameWindow) return;
      const signal = parseCanvasFrameSignal(e.data);
      if (signal?.kind === "scroll") {
        previewScrollRef.current = { x: signal.x, y: signal.y };
        return;
      }
      if (signal?.kind === "ready") {
        const { x, y } = previewScrollRef.current;
        if (x > 0 || y > 0) frameWindow.postMessage(canvasRestoreScrollMessage(x, y), "*");
        return;
      }
      const report = parseCanvasReport(e.data);
      if (!report) return;
      setLogs((prev) => {
        // 같은 내용이 이어서 찍히면 한 줄로 묶고 횟수만 센다.
        const last = prev[prev.length - 1];
        if (last && last.level === report.level && last.text === report.text) {
          return [...prev.slice(0, -1), { ...last, count: last.count + 1 }];
        }
        logIdRef.current += 1;
        const entry = { id: logIdRef.current, level: report.level, text: report.text, count: 1 };
        return [...prev, entry].slice(-MAX_LOGS);
      });
      if (report.kind === "error") {
        setErrors((prev) => [...prev, report.text.slice(0, 300)].slice(-MAX_ERRORS));
        setErrorsDismissed(false);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [editable, isCode]);

  // 맨 아래를 보고 있을 때만 새 출력을 따라 내려간다.
  useEffect(() => {
    const list = consoleListRef.current;
    if (list && stickToBottomRef.current) list.scrollTop = list.scrollHeight;
  }, [logs, consoleOpen]);

  // ── 전체화면 ────────────────────────────────────────────────
  useLayoutEffect(() => {
    if (fullscreen) document.body.appendChild(host);
    else slotRef.current?.appendChild(host);
  }, [fullscreen, host]);

  useEffect(() => () => host.remove(), [host]);

  useEffect(() => {
    if (!fullscreen) return undefined;
    const onEsc = (e: KeyboardEvent) => {
      // 코드 편집기가 먼저 쓴 Esc(찾기 패널·자동완성 닫기)는 전체화면을 닫지 않는다.
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        setFullscreen(false);
      }
    };
    // body로 옮긴 틀의 클릭이 바깥(문서 편집기 등) 핸들러로 새지 않게 막는다.
    const stop = (e: Event) => e.stopPropagation();
    document.addEventListener("keydown", onEsc);
    host.addEventListener("pointerdown", stop);
    host.addEventListener("mousedown", stop);
    host.addEventListener("click", stop);
    return () => {
      document.removeEventListener("keydown", onEsc);
      host.removeEventListener("pointerdown", stop);
      host.removeEventListener("mousedown", stop);
      host.removeEventListener("click", stop);
    };
  }, [fullscreen, host]);

  useEffect(() => {
    // CodeMirror 등이 새 크기를 다시 재도록 알린다.
    const id = window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event("resize"));
    });
    return () => window.cancelAnimationFrame(id);
  }, [fullscreen]);

  const toggleFullscreen = () => {
    setMenuOpen(false);
    if (!isCode) {
      setUrlOverlay(true);
      return;
    }
    if (!fullscreen) {
      setPlaceholderHeight(frameRef.current?.getBoundingClientRect().height ?? null);
      setFullscreen(true);
    } else {
      setPlaceholderHeight(null);
      setFullscreen(false);
    }
  };

  useEffect(() => {
    if (!fullscreen) setPlaceholderHeight(null);
  }, [fullscreen]);

  // ── ⋯ 메뉴 ──────────────────────────────────────────────────
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (e: PointerEvent) => {
      const target = e.target as globalThis.Node | null;
      if (target && (menuRef.current?.contains(target) || moreBtnRef.current?.contains(target))) {
        return;
      }
      setMenuOpen(false);
    };
    // iframe 안을 누르면 부모 문서에는 pointerdown 대신 창 blur만 온다.
    const onBlur = () => setMenuOpen(false);
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [menuOpen]);

  const onMenuKeyDown = (e: ReactKeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      setMenuOpen(false);
      moreBtnRef.current?.focus();
    }
  };

  const commitHeightDraft = () => {
    if (heightDraft == null) return;
    const val = parseInt(heightDraft, 10);
    if (Number.isFinite(val)) updateHeight(val);
    setHeightDraft(null);
  };

  const cloneBelow = () => {
    setMenuOpen(false);
    const pos = getPos();
    if (typeof pos !== "number") return;
    editor
      .chain()
      .insertContentAt(pos + node.nodeSize, {
        type: "htmlEmbed",
        attrs: { ...node.attrs, editing: false },
      })
      .run();
  };

  const removeCanvas = () => {
    setMenuOpen(false);
    setFullscreen(false);
    deleteNode(); // 실행 취소(⌘/Ctrl+Z)로 되돌릴 수 있다
    editor.commands.focus();
  };

  // ── 높이 손잡이 ─────────────────────────────────────────────
  const onHandlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startHeight: iframeRef.current?.getBoundingClientRect().height ?? baseHeight,
    };
    setDragHeight(dragRef.current.startHeight);
  };

  const onHandlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    setDragHeight(Math.max(CANVAS_MIN_HEIGHT, drag.startHeight + (e.clientY - drag.startY)));
  };

  const endDrag = (e: ReactPointerEvent<HTMLDivElement>, commit: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (commit) updateHeight(drag.startHeight + (e.clientY - drag.startY));
    setDragHeight(null);
  };

  const onHandleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    e.stopPropagation();
    const step = e.shiftKey ? KEY_STEP_LARGE : KEY_STEP;
    updateHeight(baseHeight + (e.key === "ArrowDown" ? step : -step));
  };

  // ── 그리기 ──────────────────────────────────────────────────
  const { showEditor, showPreview } = canvasFullscreenPanes(editing, previewVisible);
  const frameClass = [
    "embed-frame",
    editing && "embed-frame-editing",
    editing && !showPreview && "embed-hide-preview",
    fullscreen && "embed-editor-fullscreen",
    fullscreen && showEditor && "embed-fs-show-editor",
    fullscreen && showPreview && "embed-fs-show-preview",
    selected && !fullscreen && "is-selected",
  ]
    .filter(Boolean)
    .join(" ");

  /**
   * 본문(코드 에디터·미리보기) 높이. 코드 에디터는 이 높이 안에서 스크롤되어
   * 코드가 길어도 캔버스가 끝없이 늘어나지 않는다.
   */
  const bodyHeight =
    dragHeight ?? (editing ? Math.max(baseHeight, CANVAS_EDITING_MIN_HEIGHT) : baseHeight);
  const frameStyle = { "--embed-body-height": `${bodyHeight}px` } as CSSProperties;

  const stop = { [EMBED_STOP_ATTR]: "" };
  const lastError = errors[errors.length - 1];
  const showErrors = errors.length > 0 && !errorsDismissed;
  const logCount = logs.reduce((sum, entry) => sum + entry.count, 0);
  const hasLogErrors = logs.some((entry) => entry.level === "error");
  const showConsoleButton = editable && isCode;

  const frame = (
    <div ref={frameRef} className={frameClass} style={frameStyle}>
      <div className="embed-head" {...stop}>
        <div className="embed-toolbar">
          <span className="embed-toolbar-title" title={label}>
            {label}
          </span>
          <div className="embed-toolbar-group embed-toolbar-actions">
            {editable && isCode && (
              <>
                <ToolbarButton
                  label={i18n.t(pendingRun ? "editor:canvas.runChanged" : "editor:canvas.rerun")}
                  className={pendingRun ? "has-pending" : undefined}
                  onClick={run}
                >
                  <RunIcon />
                </ToolbarButton>
                <ToolbarButton
                  label={i18n.t(editing ? "editor:canvas.editorOff" : "editor:canvas.editorOn")}
                  on={editing}
                  aria-pressed={editing}
                  onClick={() => setEditing(!editing)}
                >
                  <EditIcon />
                </ToolbarButton>
                <ToolbarButton
                  label={i18n.t(`editor:canvas.${consoleOpen ? "consoleClose" : "consoleOpen"}${logCount ? "N" : ""}`, { n: logCount })}
                  on={consoleOpen}
                  aria-pressed={consoleOpen}
                  aria-expanded={consoleOpen}
                  onClick={() => setConsoleOpen((v) => !v)}
                >
                  <ConsoleIcon />
                  {logCount > 0 && (
                    <span
                      className={`embed-toolbar-badge${hasLogErrors ? " is-error" : ""}`}
                      aria-hidden="true"
                    >
                      {logCount > 99 ? "99+" : logCount}
                    </span>
                  )}
                </ToolbarButton>
                {editing && (
                  <ToolbarButton
                    label={i18n.t(previewVisible ? "editor:canvas.previewOff" : "editor:canvas.previewOn")}
                    on={previewVisible}
                    aria-pressed={previewVisible}
                    onClick={() => setPreviewVisible((v) => !v)}
                  >
                    <PreviewIcon />
                  </ToolbarButton>
                )}
              </>
            )}
            <ToolbarButton
              label={i18n.t(fullscreen ? "editor:canvas.fullscreenClose" : "editor:canvas.fullscreen")}
              on={fullscreen}
              onClick={toggleFullscreen}
            >
              <FullscreenIcon />
            </ToolbarButton>
            {editable && (
              <ToolbarButton
                ref={moreBtnRef}
                label={i18n.t("editor:canvas.options")}
                on={menuOpen}
                aria-haspopup="true"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
              >
                <MoreIcon />
              </ToolbarButton>
            )}
          </div>

          {editable && menuOpen && (
            <div
              ref={menuRef}
              className="embed-menu"
              role="group"
              aria-label={i18n.t("editor:canvas.options")}
              onKeyDown={onMenuKeyDown}
            >
              <div className="embed-menu-section">
                <div className="embed-menu-label">{i18n.t("editor:canvas.height")}</div>
                <div className="embed-menu-row">
                  <div className="embed-menu-chips" role="group" aria-label={i18n.t("editor:canvas.heightPresets")}>
                    {CANVAS_HEIGHT_PRESETS.map(({ label: chip, value }) => {
                      const active = !autoHeight && shownHeight === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          className={`embed-menu-chip${active ? " active" : ""}`}
                          title={i18n.t("editor:canvas.heightPx", { px: value })}
                          aria-pressed={active}
                          onClick={() => updateHeight(value)}
                        >
                          {chip}
                        </button>
                      );
                    })}
                    {isCode && (
                      <button
                        type="button"
                        className={`embed-menu-chip${autoHeight ? " active" : ""}`}
                        title={i18n.t("editor:canvas.fitMax", { max: CANVAS_AUTO_MAX_HEIGHT })}
                        aria-pressed={autoHeight}
                        onClick={() => setAttrs({ height: CANVAS_HEIGHT_AUTO })}
                      >
                        {i18n.t("editor:canvas.fit")}
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    className="embed-height-input"
                    min={CANVAS_MIN_HEIGHT}
                    step={10}
                    aria-label={i18n.t("editor:canvas.heightInput")}
                    value={heightDraft ?? String(baseHeight)}
                    onChange={(e) => setHeightDraft(e.target.value)}
                    onBlur={commitHeightDraft}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        commitHeightDraft();
                      }
                    }}
                  />
                  <span className="embed-toolbar-label">px</span>
                </div>
                {autoHeight && (
                  <div className="embed-menu-hint" role="status">
                    {measured.frozen
                      ? i18n.t("editor:canvas.frozen")
                      : i18n.t("editor:canvas.fitRange", { min: CANVAS_MIN_HEIGHT, max: CANVAS_AUTO_MAX_HEIGHT })}
                  </div>
                )}
              </div>
              {isCode && (
                <label className="embed-menu-item">
                  <input
                    type="checkbox"
                    checked={autoRun}
                    onChange={(e) => setAutoRun(e.target.checked)}
                  />
                  <span>{i18n.t("editor:canvas.autoRun")}</span>
                </label>
              )}
              <button type="button" className="embed-menu-item" onClick={cloneBelow}>
                <CopyIcon />
                <span>{i18n.t("editor:canvas.cloneBelow")}</span>
              </button>
              <div className="embed-menu-divider" role="separator" />
              <button
                type="button"
                className="embed-menu-item embed-menu-item-danger"
                title={i18n.t("editor:canvas.undoHint")}
                aria-label={i18n.t(isCode ? "editor:canvas.deleteCanvas" : "editor:canvas.deleteEmbed")}
                onClick={removeCanvas}
              >
                <DeleteIcon />
                <span>{i18n.t(isCode ? "editor:canvas.deleteCanvas" : "editor:canvas.deleteEmbed")}</span>
              </button>
            </div>
          )}
        </div>

        {showErrors && (
          <div
            className="embed-error-bar"
            role="status"
            aria-live="polite"
            title={errors.join("\n")}
          >
            <span className="embed-error-text">
              {i18n.t(errors.length > 1 ? "editor:canvas.runErrorMore" : "editor:canvas.runError", { error: lastError, n: errors.length - 1 })}
            </span>
            {!consoleOpen && (
              <button
                type="button"
                className="embed-error-more"
                onClick={() => setConsoleOpen(true)}
              >
                {i18n.t("editor:canvas.viewInConsole")}
              </button>
            )}
            <button
              type="button"
              className="embed-error-close"
              title={i18n.t("editor:canvas.dismissError")}
              aria-label={i18n.t("editor:canvas.dismissError")}
              onClick={() => setErrorsDismissed(true)}
            >
              ×
            </button>
          </div>
        )}

        {showConsoleButton && consoleOpen && (
          <div className="embed-console">
            <div className="embed-console-head">
              <span className="embed-console-title">{i18n.t("editor:canvas.console")}</span>
              <span className="embed-console-hint">{i18n.t("editor:canvas.consoleHint")}</span>
              <button
                type="button"
                className="embed-console-btn"
                onClick={() => setLogs([])}
                disabled={logs.length === 0}
              >
                {i18n.t("editor:canvas.clear")}
              </button>
              <button
                type="button"
                className="embed-console-btn"
                aria-label={i18n.t("editor:canvas.consoleClose")}
                title={i18n.t("editor:canvas.consoleClose")}
                onClick={() => setConsoleOpen(false)}
              >
                ×
              </button>
            </div>
            <div
              ref={consoleListRef}
              className="embed-console-list"
              role="log"
              aria-label={i18n.t("editor:canvas.consoleOutput")}
              tabIndex={0}
              onScroll={(e) => {
                const el = e.currentTarget;
                stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 8;
              }}
            >
              {logs.length === 0 ? (
                <div className="embed-console-empty">
                  {i18n.t("editor:canvas.consoleEmpty")}
                </div>
              ) : (
                logs.map((entry) => (
                  <div key={entry.id} className={`embed-console-row is-${entry.level}`}>
                    <span className="embed-console-level">{i18n.t(LEVEL_LABEL[entry.level])}</span>
                    <span className="embed-console-text">{entry.text}</span>
                    {entry.count > 1 && (
                      <span className="embed-console-count" title={i18n.t("editor:canvas.repeated", { n: entry.count })}>
                        {entry.count}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {editing && (
        <div className="canvas-inline-editor" {...stop}>
          <CanvasEditor
            initial={attrs}
            draftRef={draftRef}
            onLiveChange={applyCode}
            onSubmit={(value) => {
              applyCode(value);
              draftRef.current = null;
              setAttrs({ editing: false });
            }}
          />
        </div>
      )}

      <iframe
        key={runNonce}
        ref={iframeRef}
        className="embed-canvas-iframe"
        sandbox={CANVAS_IFRAME_SANDBOX}
        title={label}
        {...(isCode ? { srcDoc: frameSrcDoc } : { src: attrs.content })}
        style={{
          display: showPreview ? "block" : "none",
          ...(fullscreen ? {} : { height: `${bodyHeight}px` }),
        }}
      />

      {editable && showPreview && !fullscreen && (
        <div
          className={`embed-resize-handle${dragHeight != null ? " is-dragging" : ""}`}
          {...stop}
          role="separator"
          tabIndex={0}
          aria-orientation="horizontal"
          aria-label={i18n.t("editor:canvas.resize")}
          aria-valuemin={CANVAS_MIN_HEIGHT}
          aria-valuenow={baseHeight}
          title={i18n.t("editor:canvas.resizeTitle")}
          onPointerDown={onHandlePointerDown}
          onPointerMove={onHandlePointerMove}
          onPointerUp={(e) => endDrag(e, true)}
          onPointerCancel={(e) => endDrag(e, false)}
          onKeyDown={onHandleKeyDown}
        />
      )}
    </div>
  );

  return (
    <NodeViewWrapper
      className="embed-shell"
      style={placeholderHeight != null ? { minHeight: placeholderHeight } : undefined}
    >
      <div ref={slotRef} />
      {createPortal(frame, host)}
      {fullscreen &&
        createPortal(
          <div
            className="embed-editor-fullscreen-backdrop"
            onPointerDown={(e) => {
              if (e.target !== e.currentTarget) return;
              e.preventDefault();
              setFullscreen(false);
            }}
          />,
          document.body
        )}
      {urlOverlay && (
        <EmbedFullscreenOverlay
          embedType="url"
          content={attrs.content}
          title={label}
          onClose={() => setUrlOverlay(false)}
        />
      )}
    </NodeViewWrapper>
  );
};

export default CanvasEmbedView;
