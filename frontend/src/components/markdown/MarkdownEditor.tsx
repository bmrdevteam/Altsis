import i18n from "i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import { getMarkRange } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import type { Slice } from "@tiptap/pm/model";
import { type SlashDialogActions } from "./extensions/slashCommand";
import { type MathEditRequest } from "./extensions/mathExtension";
import TipTapToolbar from "./TipTapToolbar";
import {
  isUserEditTransaction,
  type MarkdownEditorProps as Props,
  type MathDialogState,
} from "./markdownEditorProps";
import ToolbarContextTabs from "./ToolbarContextTabs";
import TableToolbar from "./TableToolbar";
import ImageToolbar from "./ImageToolbar";
import LinkBubbleMenu from "./LinkBubbleMenu";
import {
  CANVAS_HTML_STARTER,
  DEFAULT_CANVAS_HEIGHT,
  repairCanvasMarkdown,
} from "./canvas/canvasModel";
import ImageInsertDialog from "./ImageInsertDialog";
import YouTubeInsertDialog from "./YouTubeInsertDialog";
import LinkInsertDialog from "./LinkInsertDialog";
import MathInsertDialog from "./MathInsertDialog";
import MarkdownWysiwygView from "./MarkdownWysiwygView";
import {
  transformSpecialNodes,
  getEditorView,
} from "./extensions/youtube";
import { useEditorDraft } from "./hooks/useEditorDraft";
import { handleAtomNodeClick } from "./atomNodeClick";
import { handleTableCellClick } from "./tableCellClick";
import { serializeClipboardPlainText } from "./clipboardPlainText";
import { flattenPastedTableStyles } from "./pasteTableStyles";
import { applyMarkdownEditorHotkey } from "./markdownEditorHotkeys";
import { nestPastedTable } from "./insertEditorTable";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import {
  isInlineImageSrc,
  pastedImageFiles,
  uploadInlineImages,
} from "./inlineImageUpload";
import {
  activeToolbarPanel,
  detectEditorContext,
  resolveToolbarTab,
  type EditorContext,
  type ToolbarTab,
} from "./toolbarTab";
import { serializeEditorMarkdown } from "./serializeEditorMarkdown";
import FindPanel from "./FindPanel";
import PasteChip from "./PasteChip";
import ReviewBar from "./ReviewBar";
import DocumentBar from "./DocumentBar";
import { useEditorFullscreen } from "./hooks/useEditorFullscreen";
import style from "./markdown.module.scss";
import Svg from "assets/svg/Svg";
import "katex/dist/katex.min.css";

const nestPastedTableAtCursor = (view: EditorView, slice: Slice): boolean => {
  const tr = view.state.tr;
  if (!nestPastedTable(tr, view.state.selection, slice)) return false;
  view.dispatch(tr.scrollIntoView());
  return true;
};

/** 임시글을 저장한 지 얼마나 됐는지 */
const draftAgo = (savedAt: number): string => {
  const mins = Math.floor((Date.now() - savedAt) / 60000);
  if (mins < 1) return i18n.t("editor:ago.now");
  if (mins < 60) return i18n.t("editor:ago.min", { n: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return i18n.t("editor:ago.hour", { n: hours });
  return i18n.t("editor:ago.day", { n: Math.floor(hours / 24) });
};

type ViewMode = "wysiwyg" | "split";

const MarkdownEditor = ({
  value,
  onChange,
  placeholder = i18n.t("editor:md.placeholder"),
  minHeight = "300px",
  onImageUpload,
  onFileDrop,
  draftKey,
  title,
  onSave,
  pageViewDefault,
  fill,
  onDraftRestore,
  searchMentionUsers,
  toolbarMoreItems,
  onUserEdit,
}: Props) => {
  const { fullscreen, toggleFullscreen } = useEditorFullscreen();
  const onUserEditRef = useRef(onUserEdit);
  onUserEditRef.current = onUserEdit;
  const [viewMode, setViewMode] = useState<ViewMode>("wysiwyg");
  const [showImageDialog, setShowImageDialog] = useState(false);
  const [showYouTubeDialog, setShowYouTubeDialog] = useState(false);
  const [showLinkDialog, setShowLinkDialog] = useState(false);
  const [mathDialog, setMathDialog] = useState<MathDialogState>(null);
  const [isDragging, setIsDragging] = useState(false);
  // 에디터가 onChange로 내보낸 마지막 값. 외부 value와 다를 때만 TipTap에 동기화한다.
  // boolean isInternalUpdate는 onUpdate 후 state가 동일하면 effect가 안 돌아 플래그가
  // 남을 수 있어 Alter 반영 등 외부 setContent가 무시되는 버그가 있었다.
  const lastEmittedRef = useRef(value);
  const viewModeRef = useRef(viewMode);
  viewModeRef.current = viewMode;
  const dragCountRef = useRef(0);
  const editorRef = useRef<Editor | null>(null);
  const initialContentRef = useRef(repairCanvasMarkdown(value || ""));
  const onImageUploadRef = useRef(onImageUpload);
  onImageUploadRef.current = onImageUpload;
  const searchMentionUsersRef = useRef(searchMentionUsers);
  searchMentionUsersRef.current = searchMentionUsers;
  const titleRef = useRef(title);
  titleRef.current = title;
  const valueRef = useRef(value);
  valueRef.current = value;
  const transformTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const contentVersionRef = useRef(0);
  const openLinkDialogRef = useRef(() => {});
  openLinkDialogRef.current = () => setShowLinkDialog(true);
  const insertCanvasRef = useRef(() => {});
  const insertUploadedImagesRef = useRef<(files: File[]) => Promise<void>>(
    async () => {}
  );

  const slashActionsRef = useRef<SlashDialogActions>({});
  slashActionsRef.current = {
    openImage: () => setShowImageDialog(true),
    openYouTube: () => setShowYouTubeDialog(true),
    openEmbed: () => insertCanvasRef.current(),
    openMath: () => setMathDialog({ kind: "insert" }),
  };

  const {
    hasDraft,
    draftData,
    clearDraft,
    restoreDraft,
    dismissDraft,
    startAutoSave, markEdited: markDraftEdited, // 고친 뒤에만 임시글을 남긴다(#2483)
  } = useEditorDraft(draftKey);

  const mentionEnabled = !!searchMentionUsers;
  const extensions = useMemo(
    () =>
      createMarkdownExtensions({
        placeholder,
        searchMentionUsers: mentionEnabled
          ? (query) =>
              searchMentionUsersRef.current?.(query) ?? Promise.resolve([])
          : undefined,
        getSlashActions: () => slashActionsRef.current,
      }),
    [placeholder, mentionEnabled]
  );

  const editor = useEditor({
    extensions,
    content: initialContentRef.current,
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editorProps: {
      clipboardTextSerializer: serializeClipboardPlainText,
      transformPastedHTML: (html) => flattenPastedTableStyles(html),
      handlePaste: (view, event, slice) => {
        // 스크린샷 등 이미지 파일만 붙여 넣으면 base64 대신 업로드 URL로 넣는다
        const files = pastedImageFiles(event.clipboardData);
        if (files.length && onImageUploadRef.current) {
          event.preventDefault();
          void insertUploadedImagesRef.current(files);
          return true;
        }
        return nestPastedTableAtCursor(view, slice);
      },
      handleKeyDown: (_view, event) =>
        applyMarkdownEditorHotkey(event, {
          openLink: () => openLinkDialogRef.current(),
          undo: () => editorRef.current?.commands.undo() ?? false,
          redo: () => editorRef.current?.commands.redo() ?? false,
        }),
      handleDOMEvents: {
        // MouseDown.up보다 먼저 셀 블록을 접어, Chrome·resizable 표의 옛 doc setSelection을 피한다
        mousedown: (view, event) => {
          const mouse = event as MouseEvent;
          if (mouse.button !== 0 || mouse.shiftKey) return false;
          const coords = view.posAtCoords({
            left: mouse.clientX,
            top: mouse.clientY,
          });
          if (coords) handleTableCellClick(view, coords.pos);
          return false;
        },
      },
      handleClickOn: (view, _pos, node, nodePos, event, direct) => {
        if (event.button !== 0 || !direct) return false;
        if (node.type.name !== "image") return false;
        // selectClickedLeaf는 옛 ResolvedPos로 NodeSelection을 만들어 표 안 이미지에서 RangeError가 난다
        handleAtomNodeClick(view, nodePos);
        return true;
      },
      handleClick: (view, pos, event) => {
        if (event.button !== 0) return false;
        if (handleTableCellClick(view, pos)) return true;
        const linkType = view.state.schema.marks.link;
        if (!linkType) return false;
        const $pos = view.state.doc.resolve(pos);
        const range = getMarkRange($pos, linkType);
        if (!range) return false;
        // 클릭 시 링크만 선택 → 버블 메뉴 표시 (편집 다이얼로그는 버블의 '편집' / Mod-K)
        const tr = view.state.tr.setSelection(
          TextSelection.create(view.state.doc, range.from, range.to)
        );
        view.dispatch(tr);
        return true;
      },
    },
    onUpdate: ({ editor: ed, transaction }) => {
      if (isUserEditTransaction(transaction)) { onUserEditRef.current?.(); markDraftEdited(); }
      const md = serializeEditorMarkdown(ed);
      lastEmittedRef.current = md;
      onChange(md);
    },
  });
  editorRef.current = editor;

  // 붙여 넣은 HTML·템플릿에 섞인 base64 이미지를 업로드 URL로 바꾼다
  useEffect(() => {
    if (!editor) return;
    const sweep = () => {
      const upload = onImageUploadRef.current;
      if (!upload || editor.isDestroyed) return;
      let found = false;
      editor.state.doc.descendants((node) => {
        if (found) return false;
        if (node.type.name === "image" && isInlineImageSrc(node.attrs.src)) {
          found = true;
        }
        return !found;
      });
      if (found) void uploadInlineImages(editor, upload);
    };
    const onUpdate = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      if (transaction.docChanged) sweep();
    };
    sweep();
    editor.on("update", onUpdate);
    return () => {
      editor.off("update", onUpdate);
    };
  }, [editor]);

  // 수식 더블클릭 → 편집 다이얼로그
  useEffect(() => {
    if (!editor) return;
    const storage = editor.storage as {
      mathInline?: { openEdit: ((req: MathEditRequest) => void) | null };
    };
    if (!storage.mathInline) return;
    storage.mathInline.openEdit = (req) => {
      setMathDialog({
        kind: "edit",
        latex: req.latex,
        mathMode: req.mode,
        pos: req.pos,
      });
    };
    return () => {
      if (storage.mathInline) storage.mathInline.openEdit = null;
    };
  }, [editor]);

  // 버블은 링크만. 표/이미지는 상단 탭에서 같은 줄의 도구를 교체한다.
  const [bubbleKind, setBubbleKind] = useState<"none" | "link">("none");
  const [editorContext, setEditorContext] = useState<EditorContext>("none");
  const [toolbarTab, setToolbarTab] = useState<ToolbarTab>("format");
  const [tableSizeOpen, setTableSizeOpen] = useState(false);
  const editorContextRef = useRef<EditorContext>("none");
  const toolbarTabRef = useRef<ToolbarTab>("format");
  editorContextRef.current = editorContext;
  toolbarTabRef.current = toolbarTab;
  const [linkHover, setLinkHover] = useState<{
    href: string;
    top: number;
    left: number;
    from: number;
    to: number;
  } | null>(null);

  useEffect(() => {
    if (!editor) return;
    const syncChrome = () => {
      const { selection } = editor.state;
      const isImage =
        selection instanceof NodeSelection &&
        selection.node?.type?.name === "image";
      const context = detectEditorContext({
        isImage,
        isTable: editor.isActive("table"),
      });
      const nextTab = resolveToolbarTab({
        context,
        previousContext: editorContextRef.current,
        tab: toolbarTabRef.current,
      });
      editorContextRef.current = context;
      setEditorContext(context);
      if (nextTab !== toolbarTabRef.current) {
        toolbarTabRef.current = nextTab;
        setToolbarTab(nextTab);
      }

      if (isImage) {
        setBubbleKind("none");
      } else if (editor.isActive("link")) {
        setBubbleKind("link");
        setLinkHover(null);
      } else {
        setBubbleKind("none");
      }
    };
    syncChrome();
    editor.on("selectionUpdate", syncChrome);
    editor.on("transaction", syncChrome);
    return () => {
      editor.off("selectionUpdate", syncChrome);
      editor.off("transaction", syncChrome);
    };
  }, [editor]);

  // 링크 호버 시 URL 프리뷰 (선택 전이어도 표시)
  useEffect(() => {
    if (!editor) return;
    const dom = getEditorView(editor)?.dom;
    if (!dom) return;
    let hideTimer: ReturnType<typeof setTimeout> | null = null;

    const clearHide = () => {
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
    };

    const onMove = (e: MouseEvent) => {
      if (!editor.isEditable) return;
      if (editor.isActive("link")) {
        setLinkHover(null);
        return;
      }
      const coords = editor.view.posAtCoords({
        left: e.clientX,
        top: e.clientY,
      });
      if (!coords) {
        clearHide();
        hideTimer = setTimeout(() => setLinkHover(null), 200);
        return;
      }
      const linkType = editor.state.schema.marks.link;
      if (!linkType) return;
      const $pos = editor.state.doc.resolve(coords.pos);
      const range = getMarkRange($pos, linkType);
      if (!range) {
        clearHide();
        hideTimer = setTimeout(() => setLinkHover(null), 200);
        return;
      }
      clearHide();
      let linkHref = "";
      editor.state.doc.nodesBetween(range.from, range.to, (node) => {
        const mark = node.marks.find((m) => m.type === linkType);
        if (mark) {
          linkHref = mark.attrs.href || "";
          return false;
        }
      });
      const startCoords = editor.view.coordsAtPos(range.from);
      const endCoords = editor.view.coordsAtPos(range.to);
      setLinkHover({
        href: linkHref,
        top: startCoords.top,
        left: (startCoords.left + endCoords.right) / 2,
        from: range.from,
        to: range.to,
      });
    };

    const onLeave = (e: MouseEvent) => {
      const related = e.relatedTarget as HTMLElement | null;
      if (related?.closest?.("[data-link-hover-preview]")) return;
      clearHide();
      hideTimer = setTimeout(() => setLinkHover(null), 250);
    };

    dom.addEventListener("mousemove", onMove);
    dom.addEventListener("mouseleave", onLeave);
    return () => {
      clearHide();
      dom.removeEventListener("mousemove", onMove);
      dom.removeEventListener("mouseleave", onLeave);
    };
  }, [editor]);

  // 자동 저장 시작
  useEffect(() => {
    if (draftKey) {
      startAutoSave(() => ({
        content: valueRef.current,
        title: titleRef.current,
        savedAt: Date.now(),
      }));
    }
  }, [draftKey, startAutoSave]);

  const handleDraftRestore = () => {
    const data = restoreDraft();
    if (data) { onUserEditRef.current?.(); markDraftEdited(); }
    if (data && onDraftRestore) {
      onDraftRestore({ content: data.content, title: data.title });
    } else if (data) {
      onChange(data.content);
    }
  };

  const scheduleTransformSpecialNodes = useCallback(
    (expectedVersion?: number) => {
      if (transformTimeoutRef.current) {
        clearTimeout(transformTimeoutRef.current);
        transformTimeoutRef.current = null;
      }
      // setContent 직후 DOM/파서 반영을 기다린 뒤 한 번만 실행
      transformTimeoutRef.current = setTimeout(() => {
        transformTimeoutRef.current = null;
        if (
          expectedVersion !== undefined &&
          expectedVersion !== contentVersionRef.current
        ) {
          return;
        }
        if (!editor || editor.isDestroyed || viewModeRef.current !== "wysiwyg") {
          return;
        }
        transformSpecialNodes(editor);
      }, 0);
    },
    [editor]
  );

  useEffect(() => {
    return () => {
      if (transformTimeoutRef.current) {
        clearTimeout(transformTimeoutRef.current);
        transformTimeoutRef.current = null;
      }
    };
  }, []);

  // 에디터 초기화 후 및 WYSIWYG 전환 시 특수 노드 변환
  // ![youtube](URL) → YouTube 노드, ![embed](URL) → HtmlEmbed 노드,
  // ```html-app / ```canvas → HtmlEmbed 노드
  // useEffect를 사용하여 EditorContent가 DOM에 마운트된 후 실행되도록 보장
  useEffect(() => {
    if (!editor || viewMode !== "wysiwyg") return;
    scheduleTransformSpecialNodes();
  }, [editor, viewMode, scheduleTransformSpecialNodes]);

  // 외부 value 변경 시 에디터 동기화 (소스 모드에서 편집 후 전환 등)
  useEffect(() => {
    if (!editor) return;
    // 분할 모드에서는 textarea가 직접 value를 편집하므로
    // TipTap 동기화를 건너뛴다 (피드백 루프 방지)
    if (viewModeRef.current !== "wysiwyg") return;
    // 에디터→부모로 올라온 값이면 재주입하지 않음 (커서 점프/루프 방지)
    if (value === lastEmittedRef.current) return;
    const next = repairCanvasMarkdown(value || "");
    const currentMd = serializeEditorMarkdown(editor);
    if (value === currentMd || next === currentMd) {
      lastEmittedRef.current = value;
      return;
    }
    const version = ++contentVersionRef.current;
    // addToHistory: false로 설정하여 Ctrl+Z 시 이전 상태로 되돌리지 않음
    editor
      .chain()
      .command(({ tr }) => {
        tr.setMeta("addToHistory", false);
        return true;
      })
      .setContent(next)
      .run();
    // setContent → onUpdate가 lastEmitted를 직렬화 결과로 갱신함
    // 직렬화가 value와 달라도 루프를 막기 위해 외부 주입값을 기준으로 맞춤
    lastEmittedRef.current = value;
    // 다시 특수 노드 변환 (스케줄 중복·stale 실행 방지)
    scheduleTransformSpecialNodes(version);
  }, [value, editor, scheduleTransformSpecialNodes]);

  const handleSourceChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      onUserEditRef.current?.(); markDraftEdited();
      onChange(e.target.value);
    },
    [onChange]
  );

  const switchMode = (mode: ViewMode) => {
    if (mode === viewMode) return;
    // 분할 모드에서 WYSIWYG로 복귀 시 에디터 동기화
    if (mode === "wysiwyg" && viewMode !== "wysiwyg" && editor) {
      editor
        .chain()
        .command(({ tr }) => {
          tr.setMeta("addToHistory", false);
          return true;
        })
        .setContent(repairCanvasMarkdown(value || ""))
        .run();
      // transformSpecialNodes는 useEffect에서 viewMode 변경 후 실행됨
      // (EditorContent가 DOM에 마운트된 후 안전하게 실행)
    }
    setViewMode(mode);
  };

  slashActionsRef.current.openTable = () => {
    if (viewModeRef.current !== "wysiwyg") switchMode("wysiwyg");
    toolbarTabRef.current = "table";
    setToolbarTab("table");
    setTableSizeOpen(true);
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragCountRef.current++;
    if (dragCountRef.current === 1) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragCountRef.current--;
    if (dragCountRef.current === 0) setIsDragging(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const insertUploadedImages = async (files: File[]) => {
    const upload = onImageUploadRef.current;
    if (!upload) return;
    for (const file of files) {
      const url = await upload(file);
      const ed = editorRef.current;
      if (url && ed && !ed.isDestroyed) {
        ed.chain().focus().setImage({ src: url }).run();
      }
    }
  };
  insertUploadedImagesRef.current = insertUploadedImages;

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    dragCountRef.current = 0;
    setIsDragging(false);

    const files = Array.from(e.dataTransfer.files);
    if (!files.length) return;

    const imageFiles = files.filter((f) => f.type.startsWith("image/"));
    const otherFiles = files.filter((f) => !f.type.startsWith("image/"));

    // 이미지 파일은 업로드 후 에디터에 인라인으로 삽입
    await insertUploadedImages(imageFiles);

    // 비이미지 파일은 부모 컴포넌트에 전달
    if (otherFiles.length > 0 && onFileDrop) {
      onFileDrop(otherFiles);
    }
  };

  const insertCanvas = () => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .setHtmlEmbed({
        embedType: "code",
        html: CANVAS_HTML_STARTER,
        height: DEFAULT_CANVAS_HEIGHT,
        editing: true,
      })
      .run();
  };
  insertCanvasRef.current = insertCanvas;

  const toolbarPanel = activeToolbarPanel({
    viewMode,
    context: editorContext,
    tab: toolbarTab,
  });

  return (
    <div data-editor-root={fill ? "fill" : ""} className={`${style.editor}${fill ? ` ${style.editorFill}` : ""}${fullscreen ? ` ${style.editorFullscreen}` : ""}`}>
      {hasDraft && draftData && (
        <div className={style.draftBanner}>
          <span>
            {i18n.t("editor:md.draftBanner", { ago: draftAgo(draftData.savedAt) })}
          </span>
          <div className={style.draftBannerActions}>
            <button type="button" onClick={handleDraftRestore}>
              {i18n.t("editor:md.restore")}
            </button>
            <button type="button" onClick={dismissDraft}>
              {i18n.t("editor:c.delete")}
            </button>
          </div>
        </div>
      )}
      {editor && (
        <DocumentBar
          editor={editor}
          title={title}
          onSave={onSave}
          pageViewDefault={pageViewDefault}
          fullscreen={fullscreen}
          onToggleFullscreen={toggleFullscreen}
          sourceMode={viewMode !== "wysiwyg"}
        />
      )}
      <div className={style.toolbar}>
        <div className={style.toolbarLeading}>
          <div className={style.tabs}>
            <button
              type="button"
              title={i18n.t("editor:md.wysiwyg")}
              aria-label={i18n.t("editor:md.wysiwyg")}
              className={viewMode === "wysiwyg" ? style.active : ""}
              onClick={() => switchMode("wysiwyg")}
            >
              <Svg type="formatText" width="18px" height="18px" />
            </button>
            <button
              type="button"
              title={i18n.t("editor:md.markdown")}
              aria-label={i18n.t("editor:md.markdown")}
              className={viewMode === "split" ? style.active : ""}
              onClick={() => switchMode("split")}
            >
              <Svg type="markdown" width="18px" height="18px" />
            </button>
          </div>
          {viewMode === "wysiwyg" && (
            <ToolbarContextTabs
              context={editorContext}
              tab={toolbarTab}
              onChange={(next) => {
                toolbarTabRef.current = next;
                setToolbarTab(next);
              }}
            />
          )}
        </div>
        <div className={style.toolbarRight}>
          {toolbarPanel === "table" && editor ? (
            <TableToolbar
              editor={editor}
              sizeMenuOpen={tableSizeOpen}
              onSizeMenuOpenChange={setTableSizeOpen}
            />
          ) : toolbarPanel === "image" && editor ? (
            <ImageToolbar editor={editor} />
          ) : (
            <TipTapToolbar
              editor={editor}
              onEmbedClick={insertCanvas}
              onImageClick={() => setShowImageDialog(true)}
              onYouTubeClick={() => setShowYouTubeDialog(true)}
              onLinkClick={() => setShowLinkDialog(true)}
              onMathClick={() => setMathDialog({ kind: "insert" })}
              enableMention={!!searchMentionUsers}
              moreExtraItems={toolbarMoreItems}
            />
          )}
        </div>
      </div>

      {viewMode === "wysiwyg" && editor && <ReviewBar editor={editor} />}
      {viewMode === "wysiwyg" && editor && <FindPanel editor={editor} />}
      {viewMode === "wysiwyg" ? (
        <div
          className={style.tiptapContent}
          style={{ minHeight, position: "relative" }}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <EditorContent editor={editor} />
          {editor && <PasteChip editor={editor} />}
          {editor && bubbleKind === "link" && (
            <LinkBubbleMenu
              editor={editor}
              onEdit={() => setShowLinkDialog(true)}
            />
          )}
          {linkHover && bubbleKind !== "link" && (
            <div
              className={style.linkHoverPreview}
              data-link-hover-preview
              style={{
                top: Math.max(8, linkHover.top - 44),
                left: linkHover.left,
              }}
              onMouseLeave={() => setLinkHover(null)}
            >
              <span className={style.linkBubbleUrl} title={linkHover.href}>
                {linkHover.href || i18n.t("editor:link.noUrl")}
              </span>
              <button
                type="button"
                className={style.linkBubbleBtn}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  editor
                    ?.chain()
                    .focus()
                    .setTextSelection({
                      from: linkHover.from,
                      to: linkHover.to,
                    })
                    .run();
                  setLinkHover(null);
                  setShowLinkDialog(true);
                }}
              >
                {i18n.t("editor:c.edit")}
              </button>
              <button
                type="button"
                className={style.linkBubbleBtn}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (linkHover.href) {
                    window.open(
                      linkHover.href,
                      "_blank",
                      "noopener,noreferrer"
                    );
                  }
                }}
                disabled={!linkHover.href}
              >
                {i18n.t("editor:c.open")}
              </button>
            </div>
          )}
          {isDragging && (
            <div className={style.dropOverlay}>
              <span>{i18n.t("editor:md.dropHere")}</span>
            </div>
          )}
        </div>
      ) : (
        <div className={style.splitView} style={{ minHeight }}>
          <textarea
            className={style.splitTextarea}
            value={value}
            onChange={handleSourceChange}
            placeholder={placeholder}
          />
          <div className={style.splitDivider} />
          <div className={style.splitPreview}>
            <MarkdownWysiwygView content={value} />
          </div>
        </div>
      )}
      {showImageDialog && (
        <ImageInsertDialog
          onSubmit={(url) => {
            if (editor) {
              editor.chain().focus().setImage({ src: url }).run();
            }
          }}
          onClose={() => setShowImageDialog(false)}
          onImageUpload={onImageUpload}
        />
      )}
      {showYouTubeDialog && (
        <YouTubeInsertDialog
          onSubmit={(src) => {
            if (editor) {
              editor.chain().focus().setYoutubeVideo({ src }).run();
            }
          }}
          onClose={() => setShowYouTubeDialog(false)}
        />
      )}
      {showLinkDialog && (
        <LinkInsertDialog
          initialUrl={editor?.getAttributes("link").href || ""}
          hasExistingLink={!!editor?.isActive("link")}
          onSubmit={(url) => {
            if (editor) {
              editor
                .chain()
                .focus()
                .extendMarkRange("link")
                .setLink({ href: url })
                .run();
            }
          }}
          onRemove={() => {
            if (editor) {
              editor
                .chain()
                .focus()
                .extendMarkRange("link")
                .unsetLink()
                .run();
            }
          }}
          onClose={() => setShowLinkDialog(false)}
        />
      )}
      {mathDialog && (
        <MathInsertDialog
          title={i18n.t(mathDialog.kind === "edit" ? "editor:math.editTitle" : "editor:math.insertTitle")}
          submitLabel={i18n.t(mathDialog.kind === "edit" ? "editor:c.apply" : "editor:c.insert")}
          initialLatex={
            mathDialog.kind === "edit" ? mathDialog.latex : "E = mc^2"
          }
          initialMode={
            mathDialog.kind === "edit" ? mathDialog.mathMode : "inline"
          }
          lockMode={mathDialog.kind === "edit"}
          onSubmit={(latex, mode) => {
            if (!editor) return;
            if (mathDialog.kind === "edit") {
              const { pos } = mathDialog;
              editor.view.dispatch(
                editor.view.state.tr.setNodeMarkup(pos, undefined, { latex })
              );
              editor.commands.focus();
              return;
            }
            if (mode === "block") {
              editor
                .chain()
                .focus()
                .insertContent({ type: "mathBlock", attrs: { latex } })
                .run();
            } else {
              editor
                .chain()
                .focus()
                .insertContent({ type: "mathInline", attrs: { latex } })
                .run();
            }
          }}
          onClose={() => setMathDialog(null)}
        />
      )}
    </div>
  );
};

export default MarkdownEditor;
