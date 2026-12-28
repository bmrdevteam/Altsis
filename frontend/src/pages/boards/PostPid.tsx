/**
 * @file Post Detail Page
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 */

import { BOARD_TAB } from "utils/boardTabs";
import { formatDateTime } from "i18n/format";
import { useEffect, useMemo, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { postReadAlterLabel, postReadAlterSnapshot } from "./altBoard/boardAlterContext";
import { useParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAuth } from "contexts/authContext";
import useRegisterAlterSnapshot from "hooks/useRegisterAlterSnapshot";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";

import style from "style/pages/enrollment.module.scss";

import Button from "components/button/Button";
import Svg from "assets/svg/Svg";
import Textarea from "components/textarea/Textarea";
import { DocumentView } from "components/markdown";
import { AttachmentEmbedFrame } from "components/markdown/canvas/AttachmentEmbedFrame";

import { TPost, TPostAttachment } from "types/post";
import { TBoard } from "types/board";
import { TComment } from "types/comment";
import { replyParentId, threadComments } from "./commentThread";
import { DateRange } from "components/dateRangeFilter/DateRangeFilterDropdown";
import MergeStyleFilterBar from "components/mergeFilter/MergeStyleFilterBar";
import { getBoardDocsListPath } from "utils/boardCoursePath";
import { isSourceMode } from "components/editorModes/editorModes";
import { printSite } from "components/sitePage/SiteView";
import SourceFile from "components/editorModes/SourceFile";
import useSourceFileAPI from "hooks/useSourceFileAPI";
import ConvertPopup from "./postMode/ConvertPopup";
import ShareDialog from "components/share/ShareDialog";
import useCanShare from "components/share/useCanShare";
import SharePopup from "./postMode/SharePopup";
import type { TDocStart } from "./postMode/docStart";
import useSourceDownload, { downloadLabel } from "./postMode/useSourceDownload";
import { isSchoolManager } from "utils/schoolManager";
import { lastingFileUrls } from "utils/postFileUrl";
import { printArea } from "utils/printArea";

import UserListPopup from "./popup/UserListPopup";
import SurveyViewPopup from "./survey/SurveyViewPopup";
import surveyStyle from "./survey/survey.module.scss";
import splitStyle from "./altBoard/docsSplit.module.scss";
import DocsMenu, { TDocsMenuItem } from "./altBoard/DocsMenu";
import {
  formatDate as formatDateOnly,
  formatPermissionRead,
  stripLeadingTitleHeading,
} from "./altBoard/docsFormat";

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
  /** 넘기면 ⋯ 메뉴에 ‘바꿔 만들기’(다른 모드의 새 문서로)가 생긴다 */
  onStartNew?: (start: TDocStart) => void;
  /** 「템플릿으로 저장」(#2822). 주면 고칠 수 있는 사람의 메뉴에 나온다 */
  onSaveTemplate?: (post: Pick<TPost, "_id" | "title">) => void;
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
  onStartNew,
  onSaveTemplate,
  alterContext = false,
}: PostPidProps = {}) => {
  const { t } = useTranslation("boards");
  const { t: tEditor } = useTranslation("editor");
  const isSplit = variant === "split";
  const navigate = useAppNavigate();
  const params = useParams<{ boardId: string; postId: string }>();
  const boardId = boardIdProp ?? params.boardId;
  const postId = postIdProp ?? params.postId;
  const { currentUser, currentSchool, currentRegistration } = useAuth();
  const canShare = useCanShare();
  const { PostAPI, CommentAPI, SurveyResponseAPI, BoardAPI } = useAPIv2();

  const [post, setPost] = useState<TPost | null>(null);
  const [board, setBoard] = useState<TBoard | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showReadersPopup, setShowReadersPopup] = useState(false);
  const [converting, setConverting] = useState(false);
  const [sharing, setSharing] = useState(false);

  const goDocsList = () => {
    if (onBack) {
      onBack();
      return;
    }
    navigate(
      board
        ? getBoardDocsListPath(board)
        : `/boards/${boardId}#${BOARD_TAB.docs}`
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
    // 본문 첫 줄이 제목과 같은 큰 제목이면 머리의 제목과 겹치므로 보기에서만 뺀다
    return lastingFileUrls(stripLeadingTitleHeading(post.content, post.title));
  }, [post?.content, post?.title]);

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
    label: postReadAlterLabel(post?.title),
    boardId: boardId || "",
    boardName: board?.name || "",
    postId: post?._id || "",
    getChatSnapshot: () => (post ? postReadAlterSnapshot(board?.name, post, comments) : null),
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
      alert(t("postView.deleteNeedsDraft"));
      return;
    }
    if (!window.confirm(t("postView.deleteConfirm"))) return;

    try {
      await PostAPI.DPost({ params: { _id: postId } });
      alert(t("postView.deleted"));
      goDocsList();
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const handleSetDraft = async () => {
    if (!postId || !post || post.isDraft) return;
    if (
      !window.confirm(
        t("postView.draftConfirm")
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

  const formatDate = formatDateTime;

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
    if (!window.confirm(t("postView.commentDeleteConfirm"))) return;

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

  const { RPostSource } = useSourceFileAPI();
  const downloadSource = useSourceDownload();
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
      return <div className={splitStyle.paneLoading}>{t("compose.loading")}</div>;
    }
    return (
      <div className={style.section}>
        <p>{t("postView.loadingPost")}</p>
      </div>
    );
  }

  const sourceMode = post.docSource?.mode;
  const source = post.docSource && isSourceMode(sourceMode) ? { mode: sourceMode, key: post.docSource.key } : null;
  const attachments = (post.attachments || []).filter((file) => !source || file.key !== source.key);

  const moreItems: TDocsMenuItem[] = [
    {
      label: t("postView.print"),
      icon: "print",
      onSelect: () => (source?.mode === "site" ? printSite : printArea)(contentPrintRef.current),
    },
    {
      label: t(`postView.${downloadLabel(source?.mode)}`),
      icon: "download",
      onSelect: () => (source ? downloadSource(post) : downloadMarkdown()),
    },
  ];
  if (source?.mode === "site" && !post.isDraft && canEdit && (isManager || currentRegistration?.role === "teacher")) {
    moreItems.unshift({ label: tEditor("share.title"), icon: "link", onSelect: () => setSharing(true) });
  }
  // 기록을 불러와 채우는 글(_mergeApplied)은 학생의 응답이 본문이 되므로 내보내지 않는다
  if (source?.mode !== "site" && post._mergeApplied === undefined && !post.isDraft && canEdit && canShare) {
    moreItems.unshift({ label: tEditor("share.title"), icon: "link", onSelect: () => setSharing(true) });
  }
  if (canEdit && onDuplicate && postId) {
    moreItems.push({
      label: t("postView.duplicate"),
      icon: "copy",
      onSelect: () => onDuplicate(postId),
    });
  }
  if (onStartNew) moreItems.push({ label: tEditor("mode.convert"), icon: "convert", onSelect: () => setConverting(true) });
  if (canEdit && onSaveTemplate) {
    moreItems.push({
      label: t("activity.saveAsTemplate"),
      icon: "save",
      onSelect: () => onSaveTemplate(post),
    });
  }
  if (canEdit && isManager) {
    moreItems.push({
      label: post.isPinned ? t("postView.unpin") : t("postView.pin"),
      icon: post.isPinned ? "pinOff" : "pin",
      onSelect: handlePin,
    });
  }
  if (canEdit) {
    moreItems.push(
      post.isDraft
        ? { label: t("postView.delete"), icon: "trash", danger: true, onSelect: handleDelete }
        : { label: t("compose.toDraft"), icon: "archive", onSelect: handleSetDraft }
    );
  }

  const docActions = (
    <div className={splitStyle.docActions}>
      {canEdit && (
        <button
          type="button"
          className={splitStyle.secondaryBtn}
          onClick={goEdit}
        >
          <Svg type="edit" width="15px" height="15px" />
          {t("postView.edit")}
        </button>
      )}
      <DocsMenu label={t("postView.more")} items={moreItems} />
    </div>
  );

  // 문서 머리: 탭 안 분할 화면과 단독 화면(휴대폰)이 같이 쓴다
  const docHeader = (
    <header className={splitStyle.docHead}>
      <div className={splitStyle.docHeadMain}>
        <h2 className={splitStyle.docTitle}>
          {post.isPinned && <span className={splitStyle.tagPin}>{t("postView.pinned")}</span>}
          {post.title || t("compose.untitled")}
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
          {isSplit && post.authorId && (
            <span className={splitStyle.docFaint}>{post.authorId}</span>
          )}
          <span className={splitStyle.docFaint}>·</span>
          {/* 좁은 단독 화면에서는 한 줄에 들어가게 날짜만 보인다 */}
          <span title={formatDate(post.createdAt)}>
            {isSplit
              ? formatDate(post.createdAt)
              : formatDateOnly(post.createdAt)}
          </span>
          <button
            type="button"
            className={`${splitStyle.pill} ${
              post.isDraft ? splitStyle.pillDraft : ""
            }`}
            title={t("postView.readersTitle")}
            onClick={() => setShowReadersPopup(true)}
          >
            {post.isDraft ? t("compose.draft") : t("compose.public")} · {formatPermissionRead(post)}
          </button>
        </div>
      </div>
      {isSplit && docActions}
    </header>
  );

  return (
    <>
      {/* 보드 탭 안에서는 바깥 화면이 여백·스크롤을 맡으므로 겹쳐 두지 않는다 */}
      <div
        className={
          isSplit || embedded ? splitStyle.docWrap : style.section
        }
      >
      <div
        className={
          isSplit ? splitStyle.doc : `${splitStyle.doc} ${splitStyle.docPage}`
        }
      >
        {!isSplit && (
          <div className={splitStyle.docTopRow}>
            <button
              type="button"
              className={splitStyle.backBtn}
              onClick={goDocsList}
            >
              <Svg type="chevronLeft" width="18px" height="18px" />
              {t("compose.crumb")}
            </button>
            {docActions}
          </div>
        )}
        {docHeader}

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
              t("postView.mergeStripped")}
            {post._mergeTruncated &&
              t("postView.mergeTruncated")}
          </div>
        )}

        {/* 머지 검색 + 세부 필터 */}
        {post._mergeApplied && post._mergeFields && post._mergeFields.length > 0 && (
          <MergeStyleFilterBar
            keyword={mergeKeyword}
            onKeywordChange={handleMergeKeywordChange}
            keywordPlaceholder={t("postView.mergeSearch")}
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

        <div ref={contentPrintRef} className={source ? undefined : splitStyle.docBody}>
          {source ? (
            <SourceFile mode={source.mode} source={source.key} load={() => RPostSource(post._id)} />
          ) : (
            <DocumentView
              content={processedContent}
              className={splitStyle.docProse}
            />
          )}
        </div>

        {/* 첨부 (파일 + 설문) */}
        {(attachments.length > 0 ||
          (post.surveys && post.surveys.length > 0)) && (
          <div style={{ marginTop: "24px" }}>
            <div
              style={{ fontWeight: 500, marginBottom: "10px", fontSize: "14px" }}
            >
              {t("postView.attachCount", { n: attachments.length + (post.surveys?.length || 0) })}
            </div>
            <div className={surveyStyle.attachList}>
              {attachments.map((file, idx) => {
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
                  ? file.ogTitle || file.fileName || t("compose.htmlEmbed")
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
                    displayMeta = t("compose.htmlCode", { size: formatFileSize(file.fileSize) });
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
                        {survey.title || t("postView.surveyN", { n: idx + 1 })}
                      </span>
                      <span className={surveyStyle.attachItemMeta}>
                        {t("postView.surveyMeta", { q: survey.questions.length, r: survey.responseCount })}
                        {survey.settings.isAnonymous && t("postView.anonymous")}
                        {survey.settings.deadline &&
                          new Date() > new Date(survey.settings.deadline) &&
                          t("postView.closed")}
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
          <h3 className={splitStyle.commentsTitle}>
            <Trans t={t} i18nKey="postView.comments" values={{ n: comments.length }} components={{ s: <span className={splitStyle.docFaint} /> }} />
          </h3>

          {/* 댓글 목록 */}
          <div style={{ marginBottom: "16px" }}>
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
                      ↳ {comment.replyTo ? t("postView.replyTo", { name: comment.replyTo }) : t("postView.replyToDeleted")}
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
                            {t("postView.reply")}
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
                          {t("postView.edit")}
                        </span>
                        <span
                          style={{
                            fontSize: "12px",
                            color: "var(--text-color-2)",
                            cursor: "pointer",
                          }}
                          onClick={() => handleDeleteComment(comment._id)}
                        >
                          {t("postView.delete")}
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
                          {t("compose.save")}
                        </Button>
                        <Button
                          type="hover"
                          onClick={cancelEditingComment}
                          style={{ padding: "4px 12px", fontSize: "13px" }}
                        >
                          {t("compose.cancel")}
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
              ↳ {t("postView.replying", { name: replyTarget.authorName })} ·{" "}
              <span style={{ cursor: "pointer", textDecoration: "underline" }} onClick={() => setReplyTarget(null)}>
                {t("compose.cancel")}
              </span>
            </div>
          )}
          {canComment() && (
            <div className={splitStyle.commentForm}>
              <textarea
                className={splitStyle.commentInput}
                placeholder={replyTarget ? t("postView.reply") : t("postView.comment")}
                aria-label={replyTarget ? t("postView.reply") : t("postView.comment")}
                rows={1}
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
              />
              <button
                type="button"
                className={splitStyle.primaryBtnSm}
                onClick={handleSubmitComment}
                disabled={!newComment.trim()}
              >
                {t("postView.submit")}
              </button>
            </div>
          )}
        </div>
      </div>
      </div>

      {sharing && source?.mode === "site" && <SharePopup postId={post._id} onClose={() => setSharing(false)} />}
      {sharing && source?.mode !== "site" && <ShareDialog kind="post" id={post._id} onClose={() => setSharing(false)} />}
      {converting && onStartNew && (
        <ConvertPopup
          post={post}
          content={lastingFileUrls((post as any)._rawContent || post.content || "")}
          onStart={onStartNew}
          onClose={() => setConverting(false)}
        />
      )}

      {showReadersPopup && postId && (
        <UserListPopup
          title={t("postView.readers")}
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
                : t("compose.htmlEmbed")}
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
          <AttachmentEmbedFrame embed={htmlEmbedPreview} />
        </div>
      )}

    </>
  );
};

export default PostPid;
