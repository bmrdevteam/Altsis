/**
 * @file Post Detail Page
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAuth } from "contexts/authContext";
import useRegisterAlterSnapshot from "hooks/useRegisterAlterSnapshot";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import { ALTER_CHAT_SNAPSHOT_LIMITS } from "utils/alterChatSnapshot";

import style from "style/pages/enrollment.module.scss";
import abStyle from "./altBoard/altBoard.module.scss";

import Button from "components/button/Button";
import Svg from "assets/svg/Svg";
import Textarea from "components/textarea/Textarea";
import { MarkdownViewer } from "components/markdown";

import { TPost, TPostAttachment } from "types/post";
import { TBoard } from "types/board";
import { TComment } from "types/comment";
import { replyParentId, threadComments } from "./commentThread";
import { DateRange } from "components/dateRangeFilter/DateRangeFilterDropdown";
import MergeStyleFilterBar from "components/mergeFilter/MergeStyleFilterBar";
import { getBoardDocsListPath } from "utils/boardCoursePath";
import { isSchoolManager } from "utils/schoolManager";
import { printArea } from "utils/printArea";

import UserListPopup from "./popup/UserListPopup";
import SurveyViewPopup from "./survey/SurveyViewPopup";
import surveyStyle from "./survey/survey.module.scss";
import splitStyle from "./altBoard/docsSplit.module.scss";
import DocsMenu, { TDocsMenuItem } from "./altBoard/DocsMenu";
import { formatPermissionRead } from "./altBoard/docsFormat";

export type PostPidProps = {
  /** 라우트 대신 탭 내부에서 쓸 때 */
  boardId?: string;
  postId?: string;
  embedded?: boolean;
  onBack?: () => void;
  onEdit?: (postId: string) => void;
  /** "split": 문서 탭 새 디자인 — 왼쪽 목록 옆 본문 칸 */
  variant?: "page" | "split";
  /** 고정·비공개·삭제처럼 목록에 보이는 내용이 바뀌었을 때 */
  onChanged?: () => void;
  /** 넘기면 ⋯ 메뉴에 ‘복제’가 생긴다 */
  onDuplicate?: (postId: string) => void;
  /** 탭 안에 끼워 보일 때도 이 글을 Alter 화면 문맥으로 알린다(문서 탭이 보일 때만) */
  alterContext?: boolean;
};

const PostPid = ({
  boardId: boardIdProp,
  postId: postIdProp,
  embedded = false,
  onBack,
  onEdit,
  variant = "page",
  onChanged,
  onDuplicate,
  alterContext = false,
}: PostPidProps = {}) => {
  const isSplit = variant === "split";
  const navigate = useAppNavigate();
  const params = useParams<{ boardId: string; postId: string }>();
  const boardId = boardIdProp ?? params.boardId;
  const postId = postIdProp ?? params.postId;
  const { currentUser, currentSchool } = useAuth();
  const { PostAPI, CommentAPI, SurveyResponseAPI, BoardAPI } = useAPIv2();

  const [post, setPost] = useState<TPost | null>(null);
  const [board, setBoard] = useState<TBoard | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showReadersPopup, setShowReadersPopup] = useState(false);

  const goDocsList = () => {
    if (onBack) {
      onBack();
      return;
    }
    navigate(
      board
        ? getBoardDocsListPath(board)
        : `/boards/${boardId}#문서`
    );
  };

  const goEdit = () => {
    if (!postId) return;
    if (onEdit) {
      onEdit(postId);
      return;
    }
    navigate(`/boards/${boardId}/edit/${postId}`);
  };

  // 댓글 관련 상태
  const [comments, setComments] = useState<TComment[]>([]);
  const [isCommentsLoading, setIsCommentsLoading] = useState(false);
  const [newComment, setNewComment] = useState("");
  // 답글을 달 원 댓글(#799). null이면 글에 다는 댓글.
  const [replyTarget, setReplyTarget] = useState<{ _id: string; authorName: string } | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentContent, setEditingCommentContent] = useState("");
  const [activeSurveyIndex, setActiveSurveyIndex] = useState<number | null>(null);

  // 머지 필터: 키워드 검색 + 세부 필드 필터
  const [mergeKeyword, setMergeKeyword] = useState("");
  const [mergeFilters, setMergeFilters] = useState<Record<string, string>>({});
  const [mergeDateFilters, setMergeDateFilters] = useState<
    Record<string, DateRange>
  >({});

  // OG 이미지 로드 실패 추적
  const [brokenOgImages, setBrokenOgImages] = useState<Set<number>>(new Set());
  // 서명 URL 캐시 (다운로드/새 탭 열기용)
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});

  // HTML 임베드 미리보기
  const [htmlEmbedPreview, setHtmlEmbedPreview] = useState<TPostAttachment | null>(null);

  // 머지 인라인 입력

  const getSignedUrl = async (
    file: TPostAttachment,
    forView = false
  ): Promise<string> => {
    if (!file.key) return file.url;

    const cacheKey = `${file.key}-${forView ? "view" : "download"}`;
    if (signedUrls[cacheKey]) return signedUrls[cacheKey];

    try {
      const { preSignedUrl } = await PostAPI.RSignedUrlPostFile({
        query: {
          key: file.key,
          fileName: file.fileName,
          ...(forView && { view: "true" }),
        },
      });
      setSignedUrls((prev) => ({ ...prev, [cacheKey]: preSignedUrl }));
      return preSignedUrl;
    } catch {
      return file.url;
    }
  };

  // 첨부파일 서명 URL 프리페치 (비이미지 파일용)
  useEffect(() => {
    if (post?.attachments?.length) {
      post.attachments.forEach((file) => {
        if (file.key && !file.mimeType?.startsWith("image/")) {
          getSignedUrl(file, true);
        }
      });
    }
  }, [post?.attachments]);

  // S3 서명 URL → 만료되지 않는 프록시 URL로 변환
  const processedContent = useMemo(() => {
    if (!post?.content) return "";
    return post.content.replace(
      /https?:\/\/[^/\s)]*\.s3\.[^/\s)]*\.amazonaws\.com\/([^?\s)]+\/posts\/[^?\s)]+)\?[^\s)]*/g,
      (_match, key) =>
        `${process.env.REACT_APP_SERVER_URL}/api/posts/file/view?key=${encodeURIComponent(key)}`
    );
  }, [post?.content]);

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  };

  // 글 화면: Alter 에이전트가 "이 글"·"이 보드"를 지금 연 글로 고르게 알린다. 보드 문서 탭 안에 끼워 보일 때는
  // 문서 탭이 열어 둔 글일 때만(alterContext) 알린다. 화면에 보이는 댓글도 함께 넣는다(#772: 글·댓글이 보이는데
  // 화면 데이터가 비어 있다고 답함).
  useRegisterAlterSnapshot({
    enabled: (!postIdProp || alterContext) && !!post?._id,
    pageType: "board",
    label: post?.title ? `보드 글 · ${post.title}` : "보드 글",
    boardId: boardId || "",
    boardName: board?.name || "",
    postId: post?._id || "",
    getChatSnapshot: () =>
      post
        ? {
            summary: `보드 「${board?.name || "보드"}」의 글 「${post.title || "제목 없음"}」${post.isDraft ? "(비공개 초안)" : ""}`,
            items: [
              { title: post.title || "글", fields: { 본문: String(post.content || "").slice(0, ALTER_CHAT_SNAPSHOT_LIMITS.DOCUMENT_CHARS) } },
              ...comments.slice(0, 30).map((c) => ({
                title: `${c.parentComment ? "답글" : "댓글"} · ${c.authorName || "이름 없음"}`,
                fields: {
                  시각: String(c.createdAt || "").slice(0, 16).replace("T", " "),
                  내용: String(c.content || "").slice(0, 300),
                },
              })),
            ],
            isPartial: String(post.content || "").length > ALTER_CHAT_SNAPSHOT_LIMITS.DOCUMENT_CHARS || comments.length > 30,
            totalCount: 1 + comments.length,
          }
        : null,
  });

  const isAuthor = currentUser?._id === post?.author;
  const isManager = isSchoolManager(
    currentUser,
    board?.school || board?.schoolId || currentSchool?._id
  );
  const canEdit = isAuthor || isManager;

  // 댓글 작성 권한: 멤버는 댓글 가능
  const canComment = () => {
    // 보드 멤버이면 댓글 가능 (새 구조에서는 permissionComment 삭제)
    return true;
  };

  const buildMergeQuery = (
    keyword: string,
    filters: Record<string, string>,
    dateFilters: Record<string, DateRange>
  ) => {
    const query: Record<string, string> = { merge: "true" };
    const activeFilters: Record<string, any> = {};
    if (keyword.trim()) activeFilters._keyword = keyword.trim();
    for (const [key, value] of Object.entries(filters)) {
      if (value) activeFilters[key] = value;
    }
    for (const [key, range] of Object.entries(dateFilters)) {
      if (range.from || range.to) activeFilters[key] = range;
    }
    if (Object.keys(activeFilters).length > 0) {
      query.filters = JSON.stringify(activeFilters);
    }
    return query;
  };

  useEffect(() => {
    if (isLoading && postId) {
      PostAPI.RPost({
        params: { _id: postId },
        query: buildMergeQuery(mergeKeyword, mergeFilters, mergeDateFilters),
      })
        .then(async ({ post, board: loadedBoard }) => {
          setPost(post);
          setBoard(loadedBoard);
          setIsLoading(false);
          setIsCommentsLoading(true);
          // 라우트 모드: 수업 문서 목록 경로용 syllabusMeta 보강
          if (!embedded && loadedBoard?.syllabus && boardId) {
            try {
              const { board: fullBoard } = await BoardAPI.RBoard({
                params: { _id: boardId },
              });
              setBoard(fullBoard);
            } catch {
              /* ignore — fallback to /boards/...#문서 */
            }
          }
        })
        .catch((err) => {
          ALERT_ERROR(err);
          setIsLoading(false);
        });
    }
  }, [isLoading, postId]);

  // Alter가 확인 카드로 이 글을 고치거나 댓글을 달면 열린 글과 댓글을 조용히 다시 읽는다(조회수는 올리지 않음).
  const alterRefreshRef = useRef<() => void>(() => {});
  alterRefreshRef.current = () => {
    if (!postId || isLoading) return;
    PostAPI.RPost({
      params: { _id: postId },
      query: { ...buildMergeQuery(mergeKeyword, mergeFilters, mergeDateFilters), skipRead: "true" },
    })
      .then(({ post: fresh }) => {
        setPost(fresh);
        setIsCommentsLoading(true);
      })
      .catch(() => setIsCommentsLoading(true));
  };
  useEffect(() => onAlterRefresh("boards", () => alterRefreshRef.current()), []);

  // 필터 변경 시 머지 재조회
  const mergeFilterTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const contentPrintRef = useRef<HTMLDivElement>(null);

  const refetchMerge = (
    keyword: string,
    textFilters: Record<string, string>,
    dateFilters: Record<string, DateRange>
  ) => {
    if (mergeFilterTimerRef.current) clearTimeout(mergeFilterTimerRef.current);
    mergeFilterTimerRef.current = setTimeout(() => {
      if (!postId) return;
      PostAPI.RPost({
        params: { _id: postId },
        query: buildMergeQuery(keyword, textFilters, dateFilters),
      })
        .then(({ post: updatedPost }) => {
          setPost((prev) =>
            prev
              ? {
                  ...prev,
                  content: updatedPost.content,
                  _mergeFields: updatedPost._mergeFields ?? prev._mergeFields,
                  _mergeApplied: updatedPost._mergeApplied ?? prev._mergeApplied,
                }
              : prev
          );
        })
        .catch((err) => ALERT_ERROR(err));
    }, 400);
  };

  const handleMergeKeywordChange = (value: string) => {
    setMergeKeyword(value);
    refetchMerge(value, mergeFilters, mergeDateFilters);
  };

  const handleMergeFilterChange = (label: string, value: string) => {
    const next = { ...mergeFilters, [label]: value };
    setMergeFilters(next);
    refetchMerge(mergeKeyword, next, mergeDateFilters);
  };

  const handleMergeDateFilterChange = (label: string, range: DateRange) => {
    const next = { ...mergeDateFilters, [label]: range };
    setMergeDateFilters(next);
    refetchMerge(mergeKeyword, mergeFilters, next);
  };

  const clearMergeFilters = () => {
    setMergeKeyword("");
    setMergeFilters({});
    setMergeDateFilters({});
    if (!postId) return;
    PostAPI.RPost({
      params: { _id: postId },
      query: { merge: "true" },
    })
      .then(({ post: updatedPost }) => {
        setPost((prev) =>
          prev
            ? {
                ...prev,
                content: updatedPost.content,
                _mergeFields: updatedPost._mergeFields ?? prev._mergeFields,
              }
            : prev
        );
      })
      .catch((err) => ALERT_ERROR(err));
  };

  // 댓글 로드
  useEffect(() => {
    if (isCommentsLoading && postId) {
      CommentAPI.RComments({ query: { post: postId } })
        .then(({ comments }) => {
          setComments(comments);
          setIsCommentsLoading(false);
        })
        .catch((err) => {
          console.error("Failed to load comments:", err);
          setIsCommentsLoading(false);
        });
    }
  }, [isCommentsLoading, postId]);

  const handleDelete = async () => {
    if (!postId || !post) return;
    if (!post.isDraft) {
      alert("공개 중인 문서는 비공개로 전환한 뒤 삭제할 수 있습니다.");
      return;
    }
    if (!window.confirm("정말 삭제하시겠습니까?")) return;

    try {
      await PostAPI.DPost({ params: { _id: postId } });
      alert("삭제되었습니다.");
      goDocsList();
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const handleSetDraft = async () => {
    if (!postId || !post || post.isDraft) return;
    if (
      !window.confirm(
        "이 문서를 비공개로 전환할까요? 작성자만 볼 수 있게 됩니다."
      )
    ) {
      return;
    }
    try {
      const { post: updated } = await PostAPI.UPost({
        params: { _id: postId },
        data: { isDraft: true },
      });
      setPost((prev) =>
        prev ? { ...prev, isDraft: updated?.isDraft ?? true } : prev
      );
      onChanged?.();
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const handlePin = async () => {
    if (!postId || !post) return;

    try {
      await PostAPI.UPostPin({
        params: { _id: postId },
        data: { isPinned: !post.isPinned },
      });
      setIsLoading(true);
      onChanged?.();
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString("ko-KR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // 댓글 작성
  const handleSubmitComment = async () => {
    if (!postId || !newComment.trim()) return;

    try {
      await CommentAPI.CComment({
        data: {
          post: postId,
          content: newComment.trim(),
          ...(replyTarget ? { parentComment: replyTarget._id } : {}),
        },
      });
      setNewComment("");
      setReplyTarget(null);
      setIsCommentsLoading(true);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  // 댓글 수정
  const handleUpdateComment = async (commentId: string) => {
    if (!editingCommentContent.trim()) return;

    try {
      await CommentAPI.UComment({
        params: { _id: commentId },
        data: { content: editingCommentContent.trim() },
      });
      setEditingCommentId(null);
      setEditingCommentContent("");
      setIsCommentsLoading(true);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  // 댓글 삭제
  const handleDeleteComment = async (commentId: string) => {
    if (!window.confirm("댓글을 삭제하시겠습니까?")) return;

    try {
      await CommentAPI.DComment({ params: { _id: commentId } });
      setIsCommentsLoading(true);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  // 댓글 수정 시작
  const startEditingComment = (comment: TComment) => {
    setEditingCommentId(comment._id);
    setEditingCommentContent(comment.content);
  };

  // 댓글 수정 취소
  const cancelEditingComment = () => {
    setEditingCommentId(null);
    setEditingCommentContent("");
  };

  const downloadMarkdown = () => {
    if (!post) return;
    const raw = (post as any)._rawContent || post.content || "";
    const blob = new Blob([raw], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(post.title || "document").replace(/[/\\?%*:|"<>]/g, "_")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!post) {
    if (isSplit) {
      return <div className={splitStyle.paneLoading}>불러오는 중...</div>;
    }
    return (
      <div className={style.section}>
        <p>게시글을 불러오는 중...</p>
      </div>
    );
  }

  const moreItems: TDocsMenuItem[] = [
    {
      label: "인쇄 / 미리보기",
      icon: "print",
      onSelect: () => printArea(contentPrintRef.current),
    },
    { label: ".md 다운로드", icon: "download", onSelect: downloadMarkdown },
  ];
  if (canEdit && onDuplicate && postId) {
    moreItems.push({
      label: "복제",
      icon: "copy",
      onSelect: () => onDuplicate(postId),
    });
  }
  if (canEdit && isManager) {
    moreItems.push({
      label: post.isPinned ? "공지 고정 풀기" : "공지로 고정",
      icon: post.isPinned ? "pinOff" : "pin",
      onSelect: handlePin,
    });
  }
  if (canEdit) {
    moreItems.push(
      post.isDraft
        ? { label: "삭제", icon: "trash", danger: true, onSelect: handleDelete }
        : { label: "비공개로", icon: "archive", onSelect: handleSetDraft }
    );
  }

  const splitHeader = (
    <header className={splitStyle.docHead}>
      <div className={splitStyle.docHeadMain}>
        <h2 className={splitStyle.docTitle}>
          {post.isPinned && <span className={splitStyle.tagPin}>공지</span>}
          {post.title || "제목 없음"}
        </h2>
        <div className={splitStyle.docMeta}>
          <span
            className={splitStyle.avatar}
            style={
              post.authorProfile
                ? { backgroundImage: `url(${post.authorProfile})` }
                : undefined
            }
            aria-hidden
          >
            {!post.authorProfile && post.authorName?.charAt(0)}
          </span>
          <span className={splitStyle.docAuthor}>{post.authorName}</span>
          {post.authorId && (
            <span className={splitStyle.docFaint}>{post.authorId}</span>
          )}
          <span className={splitStyle.docFaint}>·</span>
          <span>{formatDate(post.createdAt)}</span>
          <button
            type="button"
            className={`${splitStyle.pill} ${
              post.isDraft ? splitStyle.pillDraft : ""
            }`}
            title="열람 대상 보기"
            onClick={() => setShowReadersPopup(true)}
          >
            {post.isDraft ? "비공개" : "공개"} · {formatPermissionRead(post)}
          </button>
        </div>
      </div>
      <div className={splitStyle.docActions}>
        {canEdit && (
          <button
            type="button"
            className={splitStyle.secondaryBtn}
            onClick={goEdit}
          >
            <Svg type="edit" width="15px" height="15px" />
            수정
          </button>
        )}
        <DocsMenu label="더 보기" items={moreItems} />
      </div>
    </header>
  );

  return (
    <>
      <div className={isSplit ? splitStyle.doc : style.section}>
        {isSplit ? (
          splitHeader
        ) : (
          <>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                marginBottom: "16px",
              }}
            >
              <div
                style={{
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                }}
                onClick={goDocsList}
              >
                <Svg type="chevronLeft" width="24px" height="24px" />
              </div>
              <div className={style.title} style={{ margin: 0 }}>
                {post.isPinned && (
                  <span style={{ color: "var(--accent-1)" }}>[공지] </span>
                )}
                {post.title}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "12px 0",
                borderBottom: "var(--border-default)",
                marginBottom: "24px",
                color: "var(--text-color-2)",
                fontSize: "14px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center" }}>
                <div
                  style={{
                    width: "28px",
                    height: "28px",
                    borderRadius: "50%",
                    backgroundColor: "var(--background-color-2)",
                    backgroundImage: post.authorProfile
                      ? `url(${post.authorProfile})`
                      : "none",
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                    marginRight: "8px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "12px",
                    color: "var(--text-color-2)",
                    flexShrink: 0,
                  }}
                >
                  {!post.authorProfile && post.authorName?.charAt(0)}
                </div>
                <span>
                  {post.authorName}({post.authorId})
                </span>
                <span style={{ margin: "0 8px" }}>|</span>
                <span>{formatDate(post.createdAt)}</span>
                <span style={{ margin: "0 8px" }}>|</span>
                <span
                  style={{ cursor: "pointer", textDecoration: "underline" }}
                  onClick={() => setShowReadersPopup(true)}
                >
                  열람 대상
                </span>
              </div>

              <div
                style={{ display: "flex", gap: "4px", alignItems: "center" }}
              >
                <button
                  type="button"
                  className={abStyle.formCardIconBtn}
                  title="문서 수정"
                  onClick={goEdit}
                >
                  <Svg type="write" width="20px" height="20px" />
                </button>
                {post.isDraft ? (
                  <button
                    type="button"
                    className={`${abStyle.formCardIconBtn} ${abStyle.formCardIconBtnDanger}`}
                    title="삭제"
                    onClick={handleDelete}
                  >
                    <Svg type="trash" width="20px" height="20px" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className={abStyle.formCardIconBtn}
                    title="비공개로"
                    onClick={handleSetDraft}
                  >
                    <Svg type="archive" width="20px" height="20px" />
                  </button>
                )}
              </div>
            </div>
          </>
        )}

        {(canEdit && (post._mergeStripped || post._mergeTruncated)) && (
          <div
            style={{
              marginBottom: "12px",
              padding: "10px 12px",
              background: "var(--background-color-2)",
              border: "1px solid var(--border-color)",
              borderRadius: "6px",
              fontSize: "13px",
              color: "var(--text-color-2)",
            }}
          >
            {post._mergeStripped &&
              "미지원 머지 문법(입력 form/input·조건·그룹·집계)이 문서에서 제거된 뒤 표시되었습니다. "}
            {post._mergeTruncated &&
              "데이터가 많아 일부 행·출력만 표시되었습니다."}
          </div>
        )}

        {/* 머지 검색 + 세부 필터 */}
        {post._mergeApplied && post._mergeFields && post._mergeFields.length > 0 && (
          <MergeStyleFilterBar
            keyword={mergeKeyword}
            onKeywordChange={handleMergeKeywordChange}
            keywordPlaceholder="키워드 검색 (이름, 강의실, 목적 등)"
            textFilters={mergeFilters}
            onTextFilterChange={handleMergeFilterChange}
            dateFilters={mergeDateFilters}
            onDateFilterChange={handleMergeDateFilterChange}
            fields={post._mergeFields.map((field) => ({
              key: field.label,
              label: field.label,
              type: field.type,
            }))}
            onClear={clearMergeFilters}
          />
        )}

        <div ref={contentPrintRef} style={{ minHeight: "300px" }}>
          <MarkdownViewer content={processedContent} allowHtmlApp />
        </div>

        {/* 첨부 (파일 + 설문) */}
        {((post.attachments && post.attachments.length > 0) ||
          (post.surveys && post.surveys.length > 0)) && (
          <div style={{ marginTop: "24px" }}>
            <div
              style={{ fontWeight: 500, marginBottom: "10px", fontSize: "14px" }}
            >
              첨부 (
              {(post.attachments?.length || 0) +
                (post.surveys?.length || 0)}
              )
            </div>
            <div className={surveyStyle.attachList}>
              {post.attachments?.map((file, idx) => {
                const attachType = file.type || "file";
                const isImage =
                  attachType === "file" &&
                  file.mimeType?.startsWith("image/");
                const isLink = attachType === "link";
                const isYoutube = attachType === "youtube";
                const isHtmlEmbed = attachType === "htmlEmbed";

                // 썸네일 결정
                const ogImageOk =
                  (isYoutube || isLink || isHtmlEmbed) &&
                  file.ogImage &&
                  !brokenOgImages.has(idx);

                let thumbnailContent: React.ReactNode;
                if (ogImageOk) {
                  thumbnailContent = (
                    <img
                      src={file.ogImage}
                      alt=""
                      className={surveyStyle.attachItemThumb}
                      onError={() =>
                        setBrokenOgImages((prev) => new Set(prev).add(idx))
                      }
                    />
                  );
                } else if (isImage && file.key) {
                  const imageUrl = `${process.env.REACT_APP_SERVER_URL}/api/posts/file/view?key=${encodeURIComponent(file.key)}`;
                  thumbnailContent = (
                    <img
                      src={imageUrl}
                      alt={file.fileName}
                      className={surveyStyle.attachItemThumb}
                    />
                  );
                } else {
                  const iconType = isHtmlEmbed
                    ? "htmlEmbed"
                    : isYoutube
                    ? "youtube"
                    : isLink
                    ? "linkExternal"
                    : "paperclip";
                  thumbnailContent = (
                    <div className={surveyStyle.attachItemIconLarge}>
                      <Svg type={iconType} width="24px" height="24px" />
                    </div>
                  );
                }

                // 제목 및 메타 정보
                const displayTitle = isHtmlEmbed
                  ? file.ogTitle || file.fileName || "HTML 임베드"
                  : isLink
                  ? file.ogTitle || file.url
                  : isYoutube
                  ? file.ogTitle || file.fileName
                  : file.fileName;

                let displayMeta: string;
                if (isHtmlEmbed) {
                  if (file.ogDescription) {
                    displayMeta = file.ogDescription;
                  } else if (file.embedType === "code") {
                    displayMeta = `HTML 코드 (${formatFileSize(file.fileSize)})`;
                  } else {
                    displayMeta = file.url || "HTML URL";
                  }
                } else if (isLink) {
                  try {
                    displayMeta =
                      file.ogDescription || new URL(file.url).hostname;
                  } catch {
                    displayMeta = file.url;
                  }
                } else if (isYoutube) {
                  displayMeta = "YouTube";
                } else {
                  displayMeta = formatFileSize(file.fileSize);
                }

                // 클릭 동작
                const handleClick = async () => {
                  if (isHtmlEmbed) {
                    setHtmlEmbedPreview(file);
                  } else if (isLink || isYoutube) {
                    window.open(file.url, "_blank", "noopener,noreferrer");
                  } else {
                    const url = await getSignedUrl(file, true);
                    window.open(url, "_blank");
                  }
                };

                return (
                  <div
                    key={idx}
                    className={`${surveyStyle.attachItem} ${surveyStyle.attachItemClickable}`}
                    onClick={handleClick}
                  >
                    <div className={surveyStyle.attachItemThumbArea}>
                      {thumbnailContent}
                    </div>
                    <div className={surveyStyle.attachItemBody}>
                      <div className={surveyStyle.attachItemInfo}>
                        <span className={surveyStyle.attachItemTitle}>
                          {displayTitle}
                        </span>
                        <span className={surveyStyle.attachItemMeta}>
                          {displayMeta}
                        </span>
                      </div>
                      {/* 파일: 다운로드 버튼, 링크/YouTube: 외부 링크 아이콘, HTML 임베드: 보기 아이콘 */}
                      {isHtmlEmbed ? (
                        <span
                          className={surveyStyle.attachItemBtn}
                          style={{ display: "flex", alignItems: "center" }}
                        >
                          <Svg
                            type="htmlEmbed"
                            width="18px"
                            height="18px"
                          />
                        </span>
                      ) : isLink || isYoutube ? (
                        <span
                          className={surveyStyle.attachItemBtn}
                          style={{ display: "flex", alignItems: "center" }}
                        >
                          <Svg
                            type="linkExternal"
                            width="18px"
                            height="18px"
                          />
                        </span>
                      ) : (
                        <span
                          className={surveyStyle.attachItemBtn}
                          onClick={async (e) => {
                            e.stopPropagation();
                            const url = await getSignedUrl(file, false);
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = file.fileName;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                          }}
                          style={{ display: "flex", alignItems: "center" }}
                        >
                          <Svg type="download" width="18px" height="18px" />
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
              {post.surveys?.map((survey, idx) => (
                <div
                  key={survey._id || `survey-${idx}`}
                  className={`${surveyStyle.attachItem} ${surveyStyle.attachItemClickable}`}
                  onClick={() => setActiveSurveyIndex(idx)}
                >
                  <div className={surveyStyle.attachItemThumbArea}>
                    <div className={surveyStyle.attachItemIconLarge}>
                      <Svg type="description" width="24px" height="24px" />
                    </div>
                  </div>
                  <div className={surveyStyle.attachItemBody}>
                    <div className={surveyStyle.attachItemInfo}>
                      <span className={surveyStyle.attachItemTitle}>
                        {survey.title || `설문 ${idx + 1}`}
                      </span>
                      <span className={surveyStyle.attachItemMeta}>
                        {survey.questions.length}문항 ·{" "}
                        {survey.responseCount}명 응답
                        {survey.settings.isAnonymous && " · 익명"}
                        {survey.settings.deadline &&
                          new Date() > new Date(survey.settings.deadline) &&
                          " · 마감됨"}
                      </span>
                    </div>
                    <div
                      className={surveyStyle.attachItemActions}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        type="hover"
                        onClick={async () => {
                          try {
                            const data =
                              await SurveyResponseAPI.ExportSurveyJSON({
                                params: {
                                  postId: post._id,
                                  surveyId: survey._id!,
                                },
                              });
                            const blob = new Blob(
                              [JSON.stringify(data, null, 2)],
                              { type: "application/json" }
                            );
                            const url = URL.createObjectURL(blob);
                            const link = document.createElement("a");
                            link.href = url;
                            link.download = `${
                              survey.title || "survey"
                            }.json`;
                            link.click();
                            URL.revokeObjectURL(url);
                          } catch (err) {
                            ALERT_ERROR(err);
                          }
                        }}
                        style={{ fontSize: "13px" }}
                      >
                        JSON
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 댓글 섹션 */}
        <div
          style={{
            marginTop: "32px",
            paddingTop: "24px",
            borderTop: "var(--border-default)",
          }}
        >
          <div
            style={{
              fontWeight: 600,
              fontSize: "16px",
              marginBottom: "16px",
            }}
          >
            댓글 {comments.length > 0 && `(${comments.length})`}
          </div>

          {/* 댓글 목록 */}
          <div style={{ marginBottom: "16px" }}>
            {comments.length === 0 && !isCommentsLoading && (
              <p style={{ color: "var(--text-color-2)", fontSize: "14px" }}>
                첫 번째 댓글을 작성해보세요.
              </p>
            )}
            {threadComments(comments).map((comment) => {
              const isCommentAuthor = currentUser?._id === comment.author;
              const canEditComment = isCommentAuthor || isManager;

              return (
                <div
                  key={comment._id}
                  style={{
                    padding: "12px 0",
                    borderBottom: "1px solid var(--border-color)",
                    ...(comment.depth ? { marginLeft: "28px", paddingLeft: "12px", borderLeft: "2px solid var(--border-color)" } : {}),
                  }}
                >
                  {comment.depth === 1 && (
                    <div style={{ fontSize: "12px", color: "var(--text-color-2)", marginBottom: "4px" }}>
                      ↳ {comment.replyTo ? `${comment.replyTo}님 댓글에 단 답글` : "지워진 댓글에 단 답글"}
                    </div>
                  )}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      marginBottom: "8px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center" }}>
                      <div
                        style={{
                          width: "32px",
                          height: "32px",
                          borderRadius: "50%",
                          backgroundColor: "var(--background-color-2)",
                          backgroundImage: comment.authorProfile
                            ? `url(${comment.authorProfile})`
                            : "none",
                          backgroundSize: "cover",
                          backgroundPosition: "center",
                          marginRight: "8px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "14px",
                          color: "var(--text-color-2)",
                        }}
                      >
                        {!comment.authorProfile && comment.authorName?.charAt(0)}
                      </div>
                      <div>
                        <span style={{ fontWeight: 500, fontSize: "14px" }}>
                          {comment.authorName}
                        </span>
                        <span
                          style={{
                            color: "var(--text-color-2)",
                            fontSize: "12px",
                            marginLeft: "4px",
                          }}
                        >
                          ({comment.authorId})
                        </span>
                        <span
                          style={{
                            color: "var(--text-color-2)",
                            fontSize: "12px",
                            marginLeft: "8px",
                          }}
                        >
                          {formatDate(comment.createdAt)}
                        </span>
                      </div>
                    </div>
                    {editingCommentId !== comment._id && (canEditComment || canComment()) && (
                      <div style={{ display: "flex", gap: "4px" }}>
                        {canComment() && (
                          <span
                            style={{
                              fontSize: "12px",
                              color: "var(--text-color-2)",
                              cursor: "pointer",
                            }}
                            onClick={() => {
                              const parentId = replyParentId(comment, comments);
                              const parent = comments.find((row) => row._id === parentId);
                              setReplyTarget({ _id: parentId, authorName: parent?.authorName || comment.authorName });
                            }}
                          >
                            답글
                          </span>
                        )}
                        {canEditComment && (
                          <>
                        <span
                          style={{
                            fontSize: "12px",
                            color: "var(--text-color-2)",
                            cursor: "pointer",
                          }}
                          onClick={() => startEditingComment(comment)}
                        >
                          수정
                        </span>
                        <span
                          style={{
                            fontSize: "12px",
                            color: "var(--text-color-2)",
                            cursor: "pointer",
                          }}
                          onClick={() => handleDeleteComment(comment._id)}
                        >
                          삭제
                        </span>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {editingCommentId === comment._id ? (
                    <div>
                      <Textarea
                        defaultValue={editingCommentContent}
                        onChange={(e: any) =>
                          setEditingCommentContent(e.target.value)
                        }
                        style={{ marginBottom: "8px" }}
                      />
                      <div style={{ display: "flex", gap: "8px" }}>
                        <Button
                          type="ghost"
                          onClick={() => handleUpdateComment(comment._id)}
                          style={{ padding: "4px 12px", fontSize: "13px" }}
                        >
                          저장
                        </Button>
                        <Button
                          type="hover"
                          onClick={cancelEditingComment}
                          style={{ padding: "4px 12px", fontSize: "13px" }}
                        >
                          취소
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p
                      style={{
                        fontSize: "14px",
                        margin: 0,
                        whiteSpace: "pre-wrap",
                      }}
                    >
                      {comment.content}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* 댓글 작성 */}
          {canComment() && replyTarget && (
            <div style={{ fontSize: "13px", color: "var(--text-color-2)", marginBottom: "6px" }}>
              ↳ {replyTarget.authorName}님 댓글에 답글 다는 중 ·{" "}
              <span style={{ cursor: "pointer", textDecoration: "underline" }} onClick={() => setReplyTarget(null)}>
                취소
              </span>
            </div>
          )}
          {canComment() && isSplit && (
            <div className={splitStyle.commentForm}>
              <textarea
                className={splitStyle.commentInput}
                placeholder={replyTarget ? "답글을 입력하세요" : "댓글을 입력하세요"}
                rows={2}
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
              />
              <button
                type="button"
                className={splitStyle.primaryBtnSm}
                onClick={handleSubmitComment}
                disabled={!newComment.trim()}
              >
                등록
              </button>
            </div>
          )}
          {canComment() && !isSplit && (
            <div>
              <Textarea
                placeholder={replyTarget ? "답글을 입력하세요" : "댓글을 입력하세요"}
                value={newComment}
                onChange={(e: any) => setNewComment(e.target.value)}
                style={{ marginBottom: "8px" }}
              />
              <Button
                type="ghost"
                onClick={handleSubmitComment}
                disabled={!newComment.trim()}
              >
                {replyTarget ? "답글 작성" : "댓글 작성"}
              </Button>
            </div>
          )}
        </div>

        {!isSplit && (
          <div style={{ marginTop: "24px" }}>
            <Button type="ghost" onClick={goDocsList}>
              목록으로
            </Button>
          </div>
        )}
      </div>

      {showReadersPopup && postId && (
        <UserListPopup
          title="열람 대상"
          setState={setShowReadersPopup}
          fetchUsers={() =>
            PostAPI.RPostReaders({ params: { _id: postId } })
          }
        />
      )}

      {activeSurveyIndex !== null &&
        post.surveys &&
        post.surveys[activeSurveyIndex] && (
          <SurveyViewPopup
            setState={() => setActiveSurveyIndex(null)}
            post={post}
            surveyIndex={activeSurveyIndex}
            currentUserId={currentUser?._id || ""}
            isAuthor={isAuthor}
            isManager={isManager}
          />
        )}

      {/* HTML 임베드 미리보기 오버레이 */}
      {htmlEmbedPreview && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 9999,
            backgroundColor: "rgba(0,0,0,0.8)",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "12px 16px",
              backgroundColor: "var(--background-color)",
              borderBottom: "1px solid var(--border-color)",
            }}
          >
            <span style={{ fontWeight: 500, fontSize: "14px" }}>
              {htmlEmbedPreview.embedType === "url"
                ? htmlEmbedPreview.url
                : "HTML 임베드"}
            </span>
            <button
              type="button"
              onClick={() => setHtmlEmbedPreview(null)}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: "4px 8px",
                fontSize: "20px",
                color: "var(--accent-1)",
              }}
            >
              ✕
            </button>
          </div>
          <iframe
            sandbox="allow-scripts"
            style={{
              flex: 1,
              width: "100%",
              border: "none",
              backgroundColor: "#fff",
            }}
            srcDoc={
              htmlEmbedPreview.embedType === "code" && htmlEmbedPreview.htmlContent
                ? htmlEmbedPreview.htmlContent
                : undefined
            }
            src={
              htmlEmbedPreview.embedType === "url"
                ? htmlEmbedPreview.url
                : undefined
            }
            title="HTML 임베드 미리보기"
          />
        </div>
      )}

    </>
  );
};

export default PostPid;
