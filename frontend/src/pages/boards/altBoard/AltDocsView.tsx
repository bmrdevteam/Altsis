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
import { useDocsViewHistory } from "./useDocsViewHistory";
import { docsAlterLabel } from "./boardAlterContext";

import style from "./altBoard.module.scss";
import Svg from "assets/svg/Svg";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import PostBlogView from "../views/PostBlogView";
import PostPid from "../PostPid";
import PostCreate from "../PostCreate";
import { FilterCollapseToggle } from "../CollapsibleFilterBar";
import { FILTER_BAR_OPEN_KEYS, useFilterBarOpen } from "../filterBarOpen";
import DocsListFilterBar, {
  TDocsViewCounts,
  TDocsViewFilter,
} from "./DocsListFilterBar";
import DocsSidebar from "./DocsSidebar";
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

type DocsPanel =
  | { kind: "list" }
  | { kind: "view"; postId: string }
  | {
      kind: "compose";
      postId?: string;
      importedMarkdown?: string;
      importedTitle?: string;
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
  const [panel, setPanel] = useState<DocsPanel>({ kind: "list" });
  const mdFileInputRef = useRef<HTMLInputElement>(null);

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

  // 문서를 열면 기록을 한 칸 쌓아, 뒤로 가기가 문서 목록으로 돌아오게 한다(#2575).
  const { viewPost, closeToList } = useDocsViewHistory({
    viewingId: panel.kind === "view" ? panel.postId : null,
    locked: panel.kind === "compose",
    showPost: (postId) => setPanel({ kind: "view", postId }),
    showList: () => setPanel({ kind: "list" }),
    onBackToList: () => {
      loadPosts(true);
      onPostsChanged?.();
    },
  });

  const backToList = () => {
    closeToList();
    loadPosts();
    onPostsChanged?.();
  };

  const handleClickPost = (post: TPost) => viewPost(post._id);

  const handleImportMarkdown = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result;
      if (typeof text !== "string") return;
      const baseName = file.name.replace(/\.(md|markdown|txt)$/i, "");
      setPanel({
        kind: "compose",
        importedMarkdown: text,
        importedTitle: baseName || "",
      });
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const leaveComposeOk = () =>
    panel.kind !== "compose" || window.confirm(t("docs.leaveCompose"));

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
      setPanel({ kind: "compose" });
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
          onEdit={(id) => setPanel({ kind: "compose", postId: id })}
          onChanged={refreshList}
          onDuplicate={
            canWrite()
              ? (id) => {
                  handleDuplicate(id);
                }
              : undefined
          }
        />
      );
    } else if (panel.kind === "compose") {
      const editingId = panel.postId;
      paneContent = (
        <PostCreate
          key={panel.postId || `new-${panel.importedTitle || ""}`}
          embedded
          variant="split"
          boardId={board._id}
          postId={panel.postId}
          importedMarkdown={panel.importedMarkdown}
          importedTitle={panel.importedTitle}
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
            setPanel({ kind: "compose", postId: id });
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
          onSelect={openPost}
          collapsed={listCollapsed}
          onToggleCollapsed={toggleListCollapsed}
        />
        <input
          ref={mdFileInputRef}
          type="file"
          accept=".md,.markdown,.txt"
          style={{ display: "none" }}
          onChange={handleImportMarkdown}
        />
        <section className={splitStyle.pane}>{paneContent}</section>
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
        onEdit={(id) => setPanel({ kind: "compose", postId: id })}
      />
    );
  }

  if (panel.kind === "compose") {
    return (
      <PostCreate
        key={panel.postId || `new-${panel.importedTitle || ""}`}
        embedded
        boardId={board._id}
        postId={panel.postId}
        importedMarkdown={panel.importedMarkdown}
        importedTitle={panel.importedTitle}
        onBack={backToList}
        onSaved={viewPost}
        onCreated={(id) => setPanel({ kind: "compose", postId: id })}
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
              onClick={() => setPanel({ kind: "compose" })}
            >
              <Svg type="plus" width="20px" height="20px" />
              <span className={style.modernOnly}>{t("docs.new")}</span>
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
              accept=".md,.markdown,.txt"
              style={{ display: "none" }}
              onChange={handleImportMarkdown}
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
                        <Svg type="menuBook" width="20px" height="20px" />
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
                    {editable ? (
                      <div className={style.formCardRight}>
                        <button
                          type="button"
                          className={style.formCardIconBtn}
                          title={t("docs.edit")}
                          onClick={(e) => {
                            e.stopPropagation();
                            setPanel({ kind: "compose", postId: post._id });
                          }}
                        >
                          <Svg type="write" width="20px" height="20px" />
                        </button>
                        <button
                          type="button"
                          className={style.formCardIconBtn}
                          title={t("docs.downloadMd")}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadMd(post);
                          }}
                        >
                          <Svg type="download" width="20px" height="20px" />
                        </button>
                        <button
                          type="button"
                          className={style.formCardIconBtn}
                          title={t("activity.duplicate")}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDuplicate(post._id);
                          }}
                        >
                          <Svg type="copy" width="20px" height="20px" />
                        </button>
                        {post.isDraft ? (
                          <button
                            type="button"
                            className={`${style.formCardIconBtn} ${style.formCardIconBtnDanger}`}
                            title={t("activity.delete")}
                            disabled={isDeleting}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeletePost(post);
                            }}
                          >
                            <Svg type="trash" width="20px" height="20px" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={style.formCardIconBtn}
                            title={t("activity.unpublish")}
                            disabled={isDeleting}
                            onClick={async (e) => {
                              e.stopPropagation();
                              try {
                                await PostAPI.UPost({
                                  params: { _id: post._id },
                                  data: { isDraft: true },
                                });
                                await loadPosts();
                              } catch (err) {
                                ALERT_ERROR(err);
                              }
                            }}
                          >
                            <Svg type="archive" width="20px" height="20px" />
                          </button>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
      {deletePopup}
    </div>
  );
};

export default AltDocsView;
