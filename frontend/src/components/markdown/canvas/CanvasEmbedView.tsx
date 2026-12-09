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
import {
  CANVAS_EDITING_MIN_HEIGHT,
  CANVAS_ERROR_MESSAGE,
  CANVAS_HEIGHT_PRESETS,
  CANVAS_IFRAME_SANDBOX,
  CANVAS_MIN_HEIGHT,
  effectiveCanvasHeight,
  injectCanvasErrorReporter,
  normalizeEmbedCodeAttrs,
  srcDocFromCodeAttrs,
  type HtmlEmbedAttrs,
} from "./canvasModel";
import {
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
  const label = attrs.title?.trim() || (isCode ? "캔버스" : "임베드");
  const shownHeight = effectiveCanvasHeight(attrs.height);

  const [previewVisible, setPreviewVisible] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [placeholderHeight, setPlaceholderHeight] = useState<number | null>(null);
  const [urlOverlay, setUrlOverlay] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [autoRun, setAutoRun] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);
  const [errorsDismissed, setErrorsDismissed] = useState(false);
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
  const frameSrcDoc = useMemo(
    () => (editable ? injectCanvasErrorReporter(ranSrcDoc) : ranSrcDoc),
    [editable, ranSrcDoc]
  );

  const run = () => {
    setRanSrcDoc(liveSrcDoc);
    setRunNonce((n) => n + 1); // key가 바뀌어 같은 코드도 처음부터 다시 실행
  };

  useEffect(() => {
    setErrors([]);
    setErrorsDismissed(false);
  }, [frameSrcDoc, runNonce]);

  useEffect(() => {
    if (!editable || !isCode) return undefined;
    const onMessage = (e: MessageEvent) => {
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow) return;
      const data = e.data as { type?: string; message?: unknown; line?: unknown };
      if (!data || data.type !== CANVAS_ERROR_MESSAGE) return;
      const line = Number(data.line) > 0 ? ` · ${Number(data.line)}번째 줄` : "";
      const message = `${String(data.message ?? "알 수 없는 오류").slice(0, 300)}${line}`;
      setErrors((prev) => [...prev, message].slice(-MAX_ERRORS));
      setErrorsDismissed(false);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [editable, isCode]);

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
      startHeight: iframeRef.current?.getBoundingClientRect().height ?? shownHeight,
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
    updateHeight(shownHeight + (e.key === "ArrowDown" ? step : -step));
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
    dragHeight ??
    (editing ? Math.max(shownHeight, CANVAS_EDITING_MIN_HEIGHT) : shownHeight);
  const frameStyle = { "--embed-body-height": `${bodyHeight}px` } as CSSProperties;

  const stop = { [EMBED_STOP_ATTR]: "" };
  const lastError = errors[errors.length - 1];
  const showErrors = errors.length > 0 && !errorsDismissed;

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
                  label={pendingRun ? "바뀐 코드 실행 (자동 실행 꺼짐)" : "다시 실행"}
                  className={pendingRun ? "has-pending" : undefined}
                  onClick={run}
                >
                  <RunIcon />
                </ToolbarButton>
                <ToolbarButton
                  label={editing ? "에디터 끄기" : "에디터 켜기"}
                  on={editing}
                  aria-pressed={editing}
                  onClick={() => setEditing(!editing)}
                >
                  <EditIcon />
                </ToolbarButton>
                {editing && (
                  <ToolbarButton
                    label={previewVisible ? "미리보기 끄기" : "미리보기 켜기"}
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
              label={fullscreen ? "전체화면 닫기" : "전체화면"}
              on={fullscreen}
              onClick={toggleFullscreen}
            >
              <FullscreenIcon />
            </ToolbarButton>
            {editable && (
              <ToolbarButton
                ref={moreBtnRef}
                label="캔버스 옵션"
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
              aria-label="캔버스 옵션"
              onKeyDown={onMenuKeyDown}
            >
              <div className="embed-menu-section">
                <div className="embed-menu-label">높이</div>
                <div className="embed-menu-row">
                  <div className="embed-menu-chips" role="group" aria-label="캔버스 높이 프리셋">
                    {CANVAS_HEIGHT_PRESETS.map(({ label: chip, value }) => {
                      const active = shownHeight === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          className={`embed-menu-chip${active ? " active" : ""}`}
                          title={`높이 ${value}px`}
                          aria-pressed={active}
                          onClick={() => updateHeight(value)}
                        >
                          {chip}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="number"
                    className="embed-height-input"
                    min={CANVAS_MIN_HEIGHT}
                    step={10}
                    aria-label="캔버스 높이(px)"
                    value={heightDraft ?? String(shownHeight)}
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
              </div>
              {isCode && (
                <label className="embed-menu-item">
                  <input
                    type="checkbox"
                    checked={autoRun}
                    onChange={(e) => setAutoRun(e.target.checked)}
                  />
                  <span>코드 바꾸면 자동 실행</span>
                </label>
              )}
              <button type="button" className="embed-menu-item" onClick={cloneBelow}>
                <CopyIcon />
                <span>아래에 복제</span>
              </button>
              <div className="embed-menu-divider" role="separator" />
              <button
                type="button"
                className="embed-menu-item embed-menu-item-danger"
                title="⌘/Ctrl+Z로 되돌릴 수 있습니다"
                aria-label={isCode ? "캔버스 삭제" : "임베드 삭제"}
                onClick={removeCanvas}
              >
                <DeleteIcon />
                <span>{isCode ? "캔버스 삭제" : "임베드 삭제"}</span>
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
              실행 오류: {lastError}
              {errors.length > 1 ? ` (외 ${errors.length - 1}개)` : ""}
            </span>
            <button
              type="button"
              className="embed-error-close"
              title="오류 알림 닫기"
              aria-label="오류 알림 닫기"
              onClick={() => setErrorsDismissed(true)}
            >
              ×
            </button>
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
          aria-label="캔버스 높이 조절"
          aria-valuemin={CANVAS_MIN_HEIGHT}
          aria-valuenow={shownHeight}
          title="드래그하거나 ↑/↓ 키로 높이 조절"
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
