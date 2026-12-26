import { useTranslation } from "react-i18next";
import UserTextTrans from "i18n/UserTextTrans";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "contexts/authContext";
import { useTheme } from "contexts/themeContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import useRegisterAlterSnapshot from "hooks/useRegisterAlterSnapshot";
import { DOCS_PAGE, docsChatSnapshot } from "utils/alterDocsSnapshot";
import { isSchoolManager } from "utils/schoolManager";
import { TDocsScreen, useDocsViewHistory } from "./useDocsViewHistory";
import { docsAlterLabel } from "./boardAlterContext";

import style from "./altBoard.module.scss";
import Svg from "assets/svg/Svg";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import PostBlogView from "../views/PostBlogView";
import PostPid from "../PostPid";
import PostCreate from "../PostCreate";
import { docIcon } from "components/editorModes/sources";
import useSourceDownload from "../postMode/useSourceDownload";
import { DOC_START_ACCEPT, readDocStart, TDocStart } from "../postMode/docStart";
import { FilterCollapseToggle } from "../CollapsibleFilterBar";
import { FILTER_BAR_OPEN_KEYS, useFilterBarOpen } from "../filterBarOpen";
import DocsListFilterBar, {
  TDocsViewCounts,
  TDocsViewFilter,
} from "./DocsListFilterBar";
import DocsSidebar from "./DocsSidebar";
import DocCardActions from "./DocCardActions";
import DocSampleDialog from "./DocSampleDialog";
import DocTemplateDialogs from "./DocTemplateDialogs";
import { formatDate, formatPermissionRead } from "./docsFormat";
import splitStyle from "./docsSplit.module.scss";
import { TBoard, TBoardContentViewMode } from "types/board";
import { TPost } from "types/post";

type Props = {
  board: TBoard;
  /** 문서 목록/삭제 등 변경 후 안 읽음 뱃지 갱신 */
  onPostsChanged?: () => void;
  /** 글 목록·연 글을 Alter 화면 문맥으로 알린다(문서 탭은 보일 때만 그려지므로 기본 켬) */
  alterActive?: boolean;
  inCourse?: boolean;
};

/** 목록과 본문을 나란히 둘 만큼 화면이 넓은지 (좁으면 지금처럼 하나씩) */
const SPLIT_MIN_WIDTH = 1100;

const useWideEnough = () => {
  const [wide, setWide] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= SPLIT_MIN_WIDTH
  );
  useEffect(() => {
    const onResize = () => setWide(window.innerWidth >= SPLIT_MIN_WIDTH);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return wide;
};

const LIST_COLLAPSED_KEY = "docsListCollapsed";

const AltDocsView = ({ board, onPostsChanged, alterActive = true, inCourse }: Props) => {
  const { t } = useTranslation("boards");
  const { currentUser } = useAuth();
  const { PostAPI } = useAPIv2();

  const [posts, setPosts] = useState<TPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deletePost, setDeletePost] = useState<TPost | null>(null);
  const [panel, setPanel] = useState<TDocsScreen>({ kind: "list" });
  /** 파일을 가져오거나 다른 모드로 옮길 때마다 올라 쓰기 화면을 새로 연다 */
  const [startCount, setStartCount] = useState(0);
  const mdFileInputRef = useRef<HTMLInputElement>(null);
  // 문서 템플릿(#2822): 고르기 창과, 템플릿으로 저장할 문서
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [samplePickerOpen, setSamplePickerOpen] = useState(false);
  const [templateSource, setTemplateSource] = useState<Pick<TPost, "_id" | "title"> | null>(null);

  const [docKeyword, setDocKeyword] = useState("");
  const { open: filterBarOpen, onToggle: toggleFilterBar } = useFilterBarOpen(
    FILTER_BAR_OPEN_KEYS.docs
  );
  const [docsFilter, setDocsFilter] = useState<TDocsViewFilter>("");

  const contentViewMode: TBoardContentViewMode =
    board.contentViewMode || "table";

  const isModernStyle = useTheme().designStyle === "modern";
  const wideEnough = useWideEnough();
  const [listCollapsed, setListCollapsed] = useState(
    () => localStorage.getItem(LIST_COLLAPSED_KEY) === "1"
  );
  const toggleListCollapsed = () => {
    setListCollapsed((prev) => {
      localStorage.setItem(LIST_COLLAPSED_KEY, prev ? "0" : "1");
      return !prev;
    });
  };
  // 새 디자인: 왼쪽 목록을 남겨 두고 오른쪽에서 읽기·쓰기 (블로그 보기는 그대로)
  const splitMode = isModernStyle && wideEnough && contentViewMode !== "blog";

  const isManager = isSchoolManager(
    currentUser,
    board.school || board.schoolId
  );

  const canWrite = () => {
    if (!board) return false;
    if (isManager) return true;
    if (board.creator && board.creator === currentUser?._id) return true;
    if (board.writers?.users?.some((u) => u.userId === currentUser?.userId)) return true;
    const role = board.altBoardRole?.[currentUser?._id || ""];
    if (role === "admin" || role === "writer") return true;
    return false;
  };

  const canEditPost = (post: TPost) => {
    if (isManager) return true;
    return post.author === currentUser?._id;
  };

  // 문서 탭 목록을 Alter에 알린다(#772). 연 글은 PostPid가 알린다. 수업 문서 탭(inCourse)은 「수업명 · 문서」(#708).
  useRegisterAlterSnapshot({
    enabled: alterActive && !!board._id && panel.kind === "list", // 목록이 보일 때만(#2598: 고치기 화면에서도 참이라 돌아와도 다시 올리지 않았다)
    pageType: "board",
    label: docsAlterLabel(board.name, !!inCourse),
    boardId: board._id,
    boardName: board.name,
    getChatSnapshot: () => docsChatSnapshot(board.name, posts, { inCourse: !!inCourse, blog: contentViewMode === "blog" }),
  });

  /** silent: 나란히 보기에서 목록만 조용히 새로 고칠 때 (화면을 비우지 않음) */
  const loadPosts = async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const needsContent = contentViewMode === "blog";
      const { posts: loadedPosts } = await PostAPI.RPosts({
        query: {
          board: board._id,
          limit: DOCS_PAGE,
          ...(needsContent && { includeContent: "true" }),
        },
      });

      // 블로그 뷰: 템플릿 변수가 있는 게시글은 merge 적용
      if (needsContent) {
        const merged = await Promise.all(
          loadedPosts.map(async (p) => {
            if (p.content?.includes("{{#sheet")) {
              try {
                const { post: mergedPost } = await PostAPI.RPost({
                  params: { _id: p._id },
                  query: { merge: "true", skipRead: "true" },
                });
                return { ...p, content: mergedPost.content };
              } catch {
                return p;
              }
            }
            return p;
          })
        );
        setPosts(merged);
      } else {
        setPosts(loadedPosts);
      }
    } catch (err) {
      ALERT_ERROR(err);
    }
    setIsLoading(false);
    onPostsChanged?.();
  };

  useEffect(() => {
    loadPosts();
  }, [board._id, contentViewMode]);

  // Alter가 확인 카드로 글을 올리거나 고치면 목록을 조용히 다시 읽는다.
  const alterRefreshRef = useRef<() => void>(() => {});
  alterRefreshRef.current = () => {
    loadPosts(true);
  };
  useEffect(() => onAlterRefresh("boards", () => alterRefreshRef.current()), []);

  const hasDocFilters = !!docKeyword.trim() || !!docsFilter;

  const keywordPosts = useMemo(() => {
    const kw = docKeyword.trim().toLowerCase();
    if (!kw) return posts;
    return posts.filter(
      (p) =>
        (p.title || "").toLowerCase().includes(kw) ||
        (p.authorName || "").toLowerCase().includes(kw) ||
        (p.authorId || "").toLowerCase().includes(kw)
    );
  }, [posts, docKeyword]);

  const docsCounts: TDocsViewCounts = useMemo(() => {
    const counts = { unread: 0, pinned: 0, draft: 0 };
    for (const p of keywordPosts) {
      if (p.isUnread) counts.unread += 1;
      if (p.isPinned) counts.pinned += 1;
      if (p.isDraft) counts.draft += 1;
    }
    return counts;
  }, [keywordPosts]);

  const displayPosts = useMemo(() => {
    if (!docsFilter) return keywordPosts;
    if (docsFilter === "unread") {
      return keywordPosts.filter((p) => !!p.isUnread);
    }
    if (docsFilter === "pinned") {
      return keywordPosts.filter((p) => !!p.isPinned);
    }
    if (docsFilter === "draft") {
      return keywordPosts.filter((p) => !!p.isDraft);
    }
    return keywordPosts;
  }, [keywordPosts, docsFilter]);

  const clearDocFilters = () => {
    setDocKeyword("");
    setDocsFilter("");
  };

  const handleDuplicate = async (postId: string) => {
    try {
      await PostAPI.DuplicatePost({ params: { _id: postId } });
      loadPosts(splitMode);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const downloadSource = useSourceDownload();
  const handleDownloadMd = async (post: TPost) => {
    try {
      const { post: fullPost } = await PostAPI.RPost({
        params: { _id: post._id },
        query: { merge: "true" },
      });
      const content = fullPost.content || "";
      const blob = new Blob([content], { type: "text/markdown" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${post.title || t("docs.untitledFile")}.md`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletePost) return;
    setIsDeleting(true);
    try {
      await PostAPI.DPost({ params: { _id: deletePost._id } });
      setDeletePost(null);
      loadPosts();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsDeleting(false);
    }
  };

  /** 글쓰기 화면(PostCreate)이 채운다: 고친 것이 있으면 묻고, 나가도 되면 true */
  const confirmLeaveRef = useRef<() => boolean>(null);
  const leaveComposeOk = () => confirmLeaveRef.current?.() ?? true;

  // 문서를 열거나 쓰면 기록을 한 칸 쌓아, 뒤로 가기가 문서 목록으로 돌아오고 쓰던 글이 있으면 묻게 한다(#2575 #2583).
  const { open, closeToList } = useDocsViewHistory({
    screen: panel,
    show: setPanel,
    confirmLeave: leaveComposeOk,
    onBackToList: () => {
      loadPosts(true);
      onPostsChanged?.();
    },
  });
  const viewPost = (postId: string) => open({ kind: "view", postId });
  const composePost = (postId?: string) => open({ kind: "compose", postId });

  const backToList = () => {
    closeToList();
    loadPosts();
    onPostsChanged?.();
  };

  const handleClickPost = (post: TPost) => viewPost(post._id);

  const startFrom = (start: TDocStart) => {
    setStartCount((n) => n + 1);
    open({ kind: "compose", ...start });
  };
  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) readDocStart(file).then(startFrom).catch(ALERT_ERROR);
  };

  const openTemplatePicker = () => {
    if (leaveComposeOk()) setTemplatePickerOpen(true);
  };
  const openSamplePicker = () => {
    if (leaveComposeOk()) setSamplePickerOpen(true);
  };
  /** 템플릿은 적용하면 초안 문서가 생겨 그 편집 화면으로 가고, 샘플은 저장하지 않은 새 문서로 연다 */
  const docDialogs = (
    <>
      <DocTemplateDialogs
        boardId={board._id}
        pickerOpen={templatePickerOpen}
        onClosePicker={() => setTemplatePickerOpen(false)}
        saveSource={templateSource}
        onCloseSave={() => setTemplateSource(null)}
        onApplied={(post) => {
          loadPosts(true);
          composePost(post._id);
        }}
        onSaved={() => alert(t("activity.templateSaved"))}
      />
      <DocSampleDialog
        open={samplePickerOpen}
        onClose={() => setSamplePickerOpen(false)}
        onStart={(start) => {
          setSamplePickerOpen(false);
          startFrom(start);
        }}
      />
    </>
  );

  if (splitMode) {
    if (isLoading) return null;
    const selectedId =
      panel.kind === "view" || panel.kind === "compose"
        ? panel.postId
        : undefined;
    const openPost = (post: TPost) => {
      if (panel.kind === "view" && panel.postId === post._id) return;
      if (!leaveComposeOk()) return;
      // 문서를 열면 읽음 처리되므로 목록의 안 읽음 표시도 바로 지운다
      setPosts((prev) =>
        prev.map((p) => (p._id === post._id ? { ...p, isUnread: false } : p))
      );
      viewPost(post._id);
      onPostsChanged?.();
    };
    const startNew = () => {
      if (!leaveComposeOk()) return;
      composePost();
    };
    const importMarkdown = () => {
      if (!leaveComposeOk()) return;
      mdFileInputRef.current?.click();
    };
    const refreshList = () => {
      loadPosts(true);
    };

    let paneContent: React.ReactNode;
    if (panel.kind === "view") {
      paneContent = (
        <PostPid
          key={panel.postId}
          alterContext={alterActive}
          embedded
          variant="split"
          boardId={board._id}
          postId={panel.postId}
          onBack={() => {
            closeToList();
            refreshList();
          }}
          onEdit={composePost}
          onChanged={refreshList}
          onDuplicate={
            canWrite()
              ? (id) => {
                  handleDuplicate(id);
                }
              : undefined
          }
          onStartNew={canWrite() ? startFrom : undefined}
          onSaveTemplate={setTemplateSource}
        />
      );
    } else if (panel.kind === "compose") {
      const editingId = panel.postId;
      paneContent = (
        <PostCreate
          key={panel.postId || `new-${startCount}`}
          confirmLeaveRef={confirmLeaveRef}
          embedded
          variant="split"
          boardId={board._id}
          {...panel}
          onStartNew={startFrom}
          onBack={() => {
            if (editingId) viewPost(editingId);
            else closeToList();
            refreshList();
          }}
          onSaved={(id) => {
            viewPost(id);
            refreshList();
          }}
          onCreated={(id) => {
            composePost(id);
            refreshList();
          }}
        />
      );
    } else {
      paneContent = (
        <div className={splitStyle.placeholder}>
          <span className={splitStyle.placeholderIcon} aria-hidden>
            <Svg type="description" width="22px" height="22px" />
          </span>
          <strong>
            {posts.length > 0
              ? t("docs.pickOne")
              : t("docs.noneYet")}
          </strong>
          {canWrite() && <span>{t("docs.newHint")}</span>}
        </div>
      );
    }

    return (
      <div className={splitStyle.split}>
        <DocsSidebar
          posts={displayPosts}
          totalCount={posts.length}
          keyword={docKeyword}
          onKeywordChange={setDocKeyword}
          filter={docsFilter}
          onFilterChange={setDocsFilter}
          counts={docsCounts}
          selectedId={selectedId}
          editing={panel.kind === "compose" && !!panel.postId}
          composingNew={panel.kind === "compose" && !panel.postId}
          canWrite={canWrite()}
          onNew={startNew}
          onImportMarkdown={importMarkdown}
          onTemplate={openTemplatePicker}
          onSample={openSamplePicker}
          onSelect={openPost}
          collapsed={listCollapsed}
          onToggleCollapsed={toggleListCollapsed}
        />
        <input
          ref={mdFileInputRef}
          type="file"
          accept={DOC_START_ACCEPT}
          style={{ display: "none" }}
          onChange={handleImportFile}
        />
        <section className={splitStyle.pane}>{paneContent}</section>
        {docDialogs}
      </div>
    );
  }

  if (panel.kind === "view") {
    return (
      <PostPid
        key={panel.postId}
        alterContext={alterActive}
        embedded
        boardId={board._id}
        postId={panel.postId}
        onBack={backToList}
        onEdit={composePost}
        onStartNew={canWrite() ? startFrom : undefined}
      />
    );
  }

  if (panel.kind === "compose") {
    return (
      <PostCreate
        key={panel.postId || `new-${startCount}`}
        confirmLeaveRef={confirmLeaveRef}
        embedded
        boardId={board._id}
        {...panel}
        onStartNew={startFrom}
        onBack={backToList}
        onSaved={viewPost}
        onCreated={composePost}
      />
    );
  }

  if (isLoading) return null;

  const pinnedCount = displayPosts.filter((p) => p.isPinned).length;

  const emptyMessage =
    posts.length > 0 && hasDocFilters ? t("docs.emptyFiltered") : t("docs.empty");

  const docsHeader = (
    <div className={style.formSectionHeaderStatic}>
      <div className={style.formSectionHeaderMain}>
        <h3 className={style.formSectionTitle}>{t("docs.title")}</h3>
        <span className={style.formSectionCount}>{displayPosts.length}</span>
      </div>
      <div className={style.formSectionStats}>
        {pinnedCount > 0 && (
          <span>
            {t("docs.pinnedStat")} <strong>{pinnedCount}</strong>
          </span>
        )}
      </div>
      <div className={style.formListToolbar}>
        <FilterCollapseToggle
          open={filterBarOpen}
          onToggle={toggleFilterBar}
          className={style.formCardIconBtn}
          activeClassName={style.formCardIconBtnActive}
          iconSize="20px"
        />
        {canWrite() && (
          <>
            {/* 활동 탭의 만들기 단추와 같은 모양(새 디자인에서는 글자 단추) */}
            <button
              type="button"
              className={`${style.formCardIconBtn} ${style.formCreateBtn}`}
              title={t("docs.new")}
              aria-label={t("docs.new")}
              onClick={() => composePost()}
            >
              <Svg type="plus" width="20px" height="20px" />
              <span className={style.modernOnly}>{t("docs.new")}</span>
            </button>
            <button
              type="button"
              className={`${style.formCardIconBtn} ${style.formCreateBtn}`}
              title={t("sample.open")}
              onClick={openSamplePicker}
            >
              <Svg type="dashboard" width="20px" height="20px" />
              <span className={style.modernOnly}>{t("sample.open")}</span>
            </button>
            <button
              type="button"
              className={`${style.formCardIconBtn} ${style.formCreateBtn}`}
              title={t("activity.createFromTemplate")}
              aria-label={t("activity.createFromTemplate")}
              onClick={openTemplatePicker}
            >
              <Svg type="article" width="20px" height="20px" />
              <span className={style.modernOnly}>{t("activity.createFromTemplate")}</span>
            </button>
            <button
              type="button"
              className={style.formCardIconBtn}
              title={t("docs.importMd")}
              onClick={() => mdFileInputRef.current?.click()}
            >
              <Svg type="upload" width="20px" height="20px" />
            </button>
            <input
              ref={mdFileInputRef}
              type="file"
              accept={DOC_START_ACCEPT}
              style={{ display: "none" }}
              onChange={handleImportFile}
            />
          </>
        )}
      </div>
    </div>
  );

  const docsFilterBar = (
    <DocsListFilterBar
      keyword={docKeyword}
      onKeywordChange={setDocKeyword}
      viewFilter={docsFilter}
      onViewFilterChange={setDocsFilter}
      counts={docsCounts}
      onClear={clearDocFilters}
      open={filterBarOpen}
    />
  );

  const deletePopup = deletePost ? (
    <Popup
      title={t("docs.deleteTitle")}
      setState={(v: boolean) => {
        if (!v && !isDeleting) setDeletePost(null);
      }}
      closeBtn={!isDeleting}
      style={{ maxWidth: "420px", width: "100%" }}
      footer={
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "8px",
          }}
        >
          <Button
            type="ghost"
            onClick={() => setDeletePost(null)}
            disabled={isDeleting}
          >
            {t("activity.cancel")}
          </Button>
          <Button
            type="ghost"
            onClick={handleDeleteConfirm}
            disabled={isDeleting}
            style={{ color: "var(--status-error)" }}
          >
            {isDeleting ? t("activity.deleting") : t("activity.delete")}
          </Button>
        </div>
      }
    >
      <div style={{ padding: "8px 4px", lineHeight: 1.6 }}>
        <div
          style={{
            marginBottom: 12,
            padding: "10px 12px",
            borderRadius: 8,
            background: "var(--status-error-bg)",
            color: "var(--status-error)",
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {t("activity.deleteWarning")}
        </div>
        <UserTextTrans
          t={t}
          i18nKey="docs.deleteConfirm"
          values={{ title: deletePost.title || t("docs.untitledFile") }}
          components={{ b: <strong /> }}
        />
        <br />
        <span style={{ color: "var(--text-color-2)", fontSize: 13 }}>
          {t("docs.deleteNote")}
        </span>
      </div>
    </Popup>
  ) : null;

  if (contentViewMode === "blog") {
    return (
      <div className={style.formList}>
        <section className={style.formSectionPanel}>
          {docsHeader}
          <div className={style.formSectionBody}>
            {docsFilterBar}
            {posts.length === 0 || displayPosts.length === 0 ? (
              <div className={style.emptyState}>{emptyMessage}</div>
            ) : (
              <div style={{ paddingTop: 12 }}>
                <PostBlogView
                  posts={displayPosts}
                  board={board}
                  onClickPost={handleClickPost}
                />
              </div>
            )}
          </div>
        </section>
        {deletePopup}
        {docDialogs}
      </div>
    );
  }

  return (
    <div className={style.formList}>
      <section className={style.formSectionPanel}>
        {docsHeader}
        <div className={style.formSectionBody}>
          {docsFilterBar}
          {posts.length === 0 || displayPosts.length === 0 ? (
            <div className={style.emptyState}>{emptyMessage}</div>
          ) : (
            <div className={style.formCardList}>
              {displayPosts.map((post) => {
                const editable = canEditPost(post);
                const leadToneClass = post.isUnread || post.isDraft
                  ? style.formCardLeadIconPending
                  : post.isPinned
                    ? style.formCardLeadIconInfo
                    : "";
                return (
                  <div
                    key={post._id}
                    className={style.formCard}
                    title={t("docs.view")}
                    onClick={() => handleClickPost(post)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleClickPost(post);
                      }
                    }}
                  >
                    <div className={style.formCardMain}>
                      <div
                        className={`${style.formCardLeadIcon} ${leadToneClass}`}
                        aria-hidden
                      >
                        <Svg type={docIcon(post.docSource?.mode) as any} width="20px" height="20px" />
                      </div>
                      <div className={style.formCardLeft}>
                        <div className={style.formCardTitle}>{post.title}</div>
                        <div className={style.formCardMeta}>
                          {post.isUnread && (
                            <span
                              className={`${style.formCardBadge} ${style.badgePending}`}
                            >
                              {t("docs.chip.unread")}
                            </span>
                          )}
                          {post.isPinned && (
                            <span
                              className={style.formCardBadge}
                              style={{
                                background: "var(--status-info-bg)",
                                color: "var(--status-info)",
                              }}
                            >
                              {t("docs.chip.pinned")}
                            </span>
                          )}
                          {post.isDraft && (
                            <span
                              className={`${style.formCardBadge} ${style.badgePending}`}
                            >
                              {t("docs.chip.draft")}
                            </span>
                          )}
                          {post.authorName && <span>{post.authorName}</span>}
                          <span>{formatDate(post.createdAt)}</span>
                          <span>{t("docs.readBy", { who: formatPermissionRead(post) })}</span>
                        </div>
                      </div>
                    </div>
                    {editable && (
                      <DocCardActions
                        post={post}
                        busy={isDeleting}
                        onEdit={() => composePost(post._id)}
                        onDownload={() => (post.docSource ? downloadSource(post) : handleDownloadMd(post))}
                        onDuplicate={() => handleDuplicate(post._id)}
                        onSaveTemplate={() => setTemplateSource(post)}
                        onDelete={() => setDeletePost(post)}
                        onUnpublish={async () => {
                          try {
                            await PostAPI.UPost({ params: { _id: post._id }, data: { isDraft: true } });
                            await loadPosts();
                          } catch (err) {
                            ALERT_ERROR(err);
                          }
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
      {deletePopup}
      {docDialogs}
    </div>
  );
};

export default AltDocsView;
