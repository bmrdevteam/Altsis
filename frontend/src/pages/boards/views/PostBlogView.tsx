import i18n from "i18n";
import { intlLocale } from "i18n/format";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TPost, TPostAttachment } from "types/post";
import { TBoard } from "types/board";
import { TComment } from "types/comment";
import { replyParentId, threadComments } from "../commentThread";
import { DocumentView } from "components/markdown";
import { AttachmentEmbedFrame } from "components/markdown/canvas/AttachmentEmbedFrame";
import { useAuth } from "contexts/authContext";
import { isSchoolManager } from "utils/schoolManager";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { openInNewTab } from "./openInNewTab";
import Svg from "assets/svg/Svg";

import style from "./postBlogView.module.scss";
import surveyStyle from "../survey/survey.module.scss";
import SurveyViewPopup from "../survey/SurveyViewPopup";

const PAGE_SIZE = 10;
const CONTENT_TRUNCATE_HEIGHT = 200;

type Props = {
  posts: TPost[];
  board: TBoard;
  onClickPost: (post: TPost) => void;
};

const formatDate = (dateStr: string) => {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);

  if (minutes < 1) return i18n.t("boards:blog.justNow");
  if (minutes < 60) return i18n.t("boards:blog.minutesAgo", { n: minutes });
  if (hours < 24) return i18n.t("boards:blog.hoursAgo", { n: hours });

  return date.toLocaleDateString(intlLocale(), {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
};

const formatFileSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
};

// S3 서명 URL → 만료되지 않는 리다이렉트 URL로 변환
const processContent = (content: string): string => {
  if (!content) return "";
  return content.replace(
    /https?:\/\/[^/\s)]*\.s3\.[^/\s)]*\.amazonaws\.com\/([^?\s)]+\/posts\/[^?\s)]+)\?[^\s)]*/g,
    (_match, key) =>
      `${process.env.REACT_APP_SERVER_URL}/api/posts/file/view?key=${encodeURIComponent(key)}`
  );
};

const getProxyUrl = (file: TPostAttachment) => {
  if (file.key) {
    return `${process.env.REACT_APP_SERVER_URL}/api/posts/file/view?key=${encodeURIComponent(file.key)}`;
  }
  return file.url;
};

/* ═══════════════════════════════════════════
   PostStreamCard — 개별 게시글 카드
   ═══════════════════════════════════════════ */

type PostStreamCardProps = {
  post: TPost;
  board: TBoard;
  commentCount: number;
  onClickPost: (post: TPost) => void;
  onCommentCountChange: (postId: string, delta: number, absolute?: number) => void;
};

const PostStreamCard = ({
  post,
  board,
  commentCount,
  onClickPost,
  onCommentCountChange,
}: PostStreamCardProps) => {
  const { currentUser } = useAuth();
  const { CommentAPI, PostAPI } = useAPIv2();

  /** 이미지가 아닌 첨부는 열람 권한을 확인한 링크로 연다. */
  const openSignedFile = (key: string, fileName = "") =>
    openInNewTab(async () => {
      const { preSignedUrl } = await PostAPI.RSignedUrlPostFile({
        query: { key, fileName, view: "true" },
      });
      return preSignedUrl;
    }).catch(ALERT_ERROR);

  // 콘텐츠 truncation
  const contentRef = useRef<HTMLDivElement>(null);
  const [isContentOverflow, setIsContentOverflow] = useState(false);
  const [isContentExpanded, setIsContentExpanded] = useState(false);

  // 댓글
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<TComment[]>([]);
  const [isCommentsLoading, setIsCommentsLoading] = useState(false);
  const [newComment, setNewComment] = useState("");
  // 답글을 달 원 댓글(#799). null이면 글에 다는 댓글.
  const [replyTarget, setReplyTarget] = useState<{ _id: string; authorName: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 팝업
  const [activeSurveyIndex, setActiveSurveyIndex] = useState<number | null>(
    null
  );
  const [htmlEmbedPreview, setHtmlEmbedPreview] = useState<TPostAttachment | null>(null);

  const processedContent = useMemo(
    () => processContent(post.content),
    [post.content]
  );

  const isManager = isSchoolManager(
    currentUser,
    board.school || board.schoolId
  );
  const canManage =
    isManager ||
    (board.creator && board.creator === currentUser?._id) ||
    post.author === currentUser?._id;

  // 콘텐츠 높이 체크
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    const check = () =>
      setIsContentOverflow(el.scrollHeight > CONTENT_TRUNCATE_HEIGHT);
    check();

    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [post.content]);

  // 댓글 로드 (showComments가 true가 되면 항상 서버에서 로드)
  useEffect(() => {
    if (showComments) {
      setIsCommentsLoading(true);
      CommentAPI.RComments({ query: { post: post._id } })
        .then(({ comments: loaded }) => {
          setComments(loaded);
          onCommentCountChange(post._id, 0, loaded.length);
        })
        .catch(console.error)
        .finally(() => setIsCommentsLoading(false));
    }
  }, [showComments]);

  const handleSubmitComment = useCallback(async () => {
    if (!newComment.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const { comment } = await CommentAPI.CComment({
        data: { post: post._id, content: newComment.trim(), ...(replyTarget ? { parentComment: replyTarget._id } : {}) },
      });
      setComments((prev) => [...prev, comment]);
      setNewComment("");
      setReplyTarget(null);
      onCommentCountChange(post._id, 1);
      if (!showComments) setShowComments(true);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsSubmitting(false);
    }
  }, [newComment, isSubmitting, post._id, showComments, replyTarget]);

  const hasAttachments =
    (post.attachments && post.attachments.length > 0) ||
    (post.surveys && post.surveys.length > 0);

  return (
    <div className={style.card}>
      <div className={style.cardBody}>
      {/* 작성자 */}
      <div className={style.authorRow}>
        <div
          className={style.authorAvatar}
          style={
            post.authorProfile
              ? { backgroundImage: `url(${post.authorProfile})` }
              : undefined
          }
        >
          {!post.authorProfile && post.authorName?.charAt(0)}
        </div>
        <span>{post.authorName}</span>
        <span className={style.dot}>·</span>
        <span>{formatDate(post.createdAt)}</span>
        {post.isUnread && <span className={style.unreadBadge}>{i18n.t("boards:blog.unread")}</span>}
      </div>

      {/* 헤더: 뱃지 + 제목 */}
      <div className={style.cardHeader}>
        <div>
          {post.isPinned && (
            <span className={style.pinnedBadge}>{i18n.t("boards:blog.pinned")}</span>
          )}
          <div
            className={style.cardTitle}
            onClick={() => onClickPost(post)}
          >
            {post.title}
          </div>
        </div>
      </div>

      {/* 본문 */}
      {post.content && (
        <>
          <div
            ref={contentRef}
            className={`${style.contentWrapper} ${
              isContentOverflow && !isContentExpanded
                ? style.contentTruncated
                : ""
            }`}
          >
            <DocumentView content={processedContent} />
          </div>
          {isContentOverflow && (
            <button
              className={style.expandBtn}
              onClick={() => setIsContentExpanded(!isContentExpanded)}
            >
              {isContentExpanded ? i18n.t("boards:blog.collapse") : i18n.t("boards:blog.more")}
            </button>
          )}
        </>
      )}

      {/* 첨부 카드 */}
      {hasAttachments && (
        <div className={style.attachmentSection}>
          {/* 파일/링크/YouTube/HTML 임베드 첨부 */}
          {post.attachments?.map((file, idx) => {
            const attachType = file.type || "file";
            const isImage =
              attachType === "file" &&
              file.mimeType?.startsWith("image/");
            const isLink = attachType === "link";
            const isYoutube = attachType === "youtube";
            const isHtmlEmbed = attachType === "htmlEmbed";

            // 썸네일
            let thumbContent: React.ReactNode;
            if ((isYoutube || isLink || isHtmlEmbed) && file.ogImage) {
              thumbContent = (
                <img
                  src={file.ogImage}
                  alt=""
                  className={surveyStyle.attachItemThumb}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                    const sibling = e.currentTarget.nextElementSibling as HTMLElement;
                    if (sibling) sibling.style.display = "flex";
                  }}
                />
              );
            } else if (isImage) {
              thumbContent = (
                <img
                  src={getProxyUrl(file)}
                  alt={file.fileName}
                  className={surveyStyle.attachItemThumb}
                />
              );
            }

            const iconType = isHtmlEmbed
              ? "htmlEmbed"
              : isYoutube
              ? "youtube"
              : isLink
              ? "linkExternal"
              : "paperclip";

            // 제목/메타
            const displayTitle = isHtmlEmbed
              ? file.ogTitle || file.fileName || i18n.t("boards:compose.htmlEmbed")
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
                displayMeta = i18n.t("boards:compose.htmlCode", { size: formatFileSize(file.fileSize) });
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

            return (
              <div
                key={idx}
                className={`${surveyStyle.attachItem} ${surveyStyle.attachItemClickable}`}
                onClick={() => {
                  if (isHtmlEmbed) {
                    setHtmlEmbedPreview(file);
                  } else if (isLink || isYoutube) {
                    window.open(file.url, "_blank", "noopener,noreferrer");
                  } else if (file.key && !isImage) {
                    openSignedFile(file.key, file.fileName);
                  } else {
                    window.open(getProxyUrl(file), "_blank");
                  }
                }}
              >
                <div className={surveyStyle.attachItemThumbArea}>
                  {thumbContent}
                  <div
                    className={surveyStyle.attachItemIconLarge}
                    style={thumbContent ? { display: "none" } : undefined}
                  >
                    <Svg type={iconType} width="24px" height="24px" />
                  </div>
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
                </div>
              </div>
            );
          })}

          {/* 설문 첨부 */}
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
                    {survey.title || i18n.t("boards:postView.surveyN", { n: idx + 1 })}
                  </span>
                  <span className={surveyStyle.attachItemMeta}>
                    {i18n.t("boards:blog.surveyMeta", { q: survey.questions.length, r: survey.responseCount })}
                    {survey.settings.isAnonymous && i18n.t("boards:postView.anonymous")}
                    {survey.settings.deadline &&
                      new Date() > new Date(survey.settings.deadline) &&
                      i18n.t("boards:postView.closed")}
                  </span>
                </div>
              </div>
            </div>
          ))}

        </div>
      )}

      </div>{/* end cardBody */}

      {/* 푸터: 댓글 */}
      <div className={style.cardFooter} onClick={() => setShowComments(!showComments)}>
        <div className={style.footerLeft}>
          <span className={style.commentToggleBtn}>
            <Svg type="chatBubble" width="14px" height="14px" />
            {i18n.t("boards:blog.commentCount", { n: commentCount })}
          </span>
        </div>
      </div>

      {/* 댓글 섹션 */}
      <div className={style.commentSection}>

        {/* 댓글 목록 + 입력 (토글) */}
        {showComments && (
          <>
            <div className={style.commentList}>
              {isCommentsLoading && (
                <div className={style.commentLoading}>
                  {i18n.t("boards:blog.commentsLoading")}
                </div>
              )}
              {!isCommentsLoading && comments.length === 0 && (
                <div className={style.commentLoading}>
                  {i18n.t("boards:blog.firstComment")}
                </div>
              )}
              {threadComments(comments).map((comment) => (
                <div
                  key={comment._id}
                  className={style.commentItem}
                  style={comment.depth ? { marginLeft: "28px", paddingLeft: "10px", borderLeft: "2px solid var(--border-color)" } : undefined}
                >
                  <div
                    className={style.commentAvatar}
                    style={
                      comment.authorProfile
                        ? {
                            backgroundImage: `url(${comment.authorProfile})`,
                          }
                        : undefined
                    }
                  >
                    {!comment.authorProfile && comment.authorName?.charAt(0)}
                  </div>
                  <div className={style.commentContent}>
                    <div>
                      <span className={style.commentAuthor}>
                        {comment.authorName}
                      </span>
                      <span className={style.commentDate}>
                        {formatDate(comment.createdAt)}
                      </span>
                    </div>
                    {comment.depth === 1 && (
                      <div className={style.commentDate}>
                        ↳ {comment.replyTo ? i18n.t("boards:postView.replyTo", { name: comment.replyTo }) : i18n.t("boards:postView.replyToDeleted")}
                      </div>
                    )}
                    <div className={style.commentText}>{comment.content}</div>
                    {currentUser && (
                      <span
                        className={style.commentDate}
                        style={{ cursor: "pointer" }}
                        onClick={() => {
                          const parentId = replyParentId(comment, comments);
                          const parent = comments.find((row) => row._id === parentId);
                          setReplyTarget({ _id: parentId, authorName: parent?.authorName || comment.authorName });
                        }}
                      >
                        {i18n.t("boards:postView.reply")}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* 댓글 입력 */}
            {currentUser && replyTarget && (
              <div className={style.commentDate}>
                ↳ {i18n.t("boards:postView.replying", { name: replyTarget.authorName })} ·{" "}
                <span style={{ cursor: "pointer", textDecoration: "underline" }} onClick={() => setReplyTarget(null)}>
                  {i18n.t("boards:compose.cancel")}
                </span>
              </div>
            )}
            {currentUser && (
              <div className={style.commentInputRow}>
                <div
                  className={style.commentAvatar}
                  style={
                    currentUser.profile
                      ? { backgroundImage: `url(${currentUser.profile})` }
                      : undefined
                  }
                >
                  {!currentUser.profile && currentUser.userName?.charAt(0)}
                </div>
                <input
                  className={style.commentInput}
                  placeholder={replyTarget ? i18n.t("boards:blog.replyPlaceholder") : i18n.t("boards:blog.commentPlaceholder")}
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmitComment();
                    }
                  }}
                  disabled={isSubmitting}
                />
                <button
                  className={style.commentSendBtn}
                  onClick={handleSubmitComment}
                  disabled={!newComment.trim() || isSubmitting}
                >
                  <Svg type="send" width="18px" height="18px" />
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* 설문 팝업 */}
      {activeSurveyIndex !== null &&
        post.surveys?.[activeSurveyIndex] && (
          <SurveyViewPopup
            setState={() => setActiveSurveyIndex(null)}
            post={post}
            surveyIndex={activeSurveyIndex}
            currentUserId={currentUser?._id || ""}
            isAuthor={currentUser?._id === post.author}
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
                : i18n.t("boards:compose.htmlEmbed")}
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

    </div>
  );
};

/* ═══════════════════════════════════════════
   PostBlogView — 스트림 컨테이너
   ═══════════════════════════════════════════ */

const PostBlogView = ({ posts, board, onClickPost }: Props) => {
  const { CommentAPI } = useAPIv2();
  const [page, setPage] = useState(0);
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>(
    {}
  );

  const totalPages = Math.ceil(posts.length / PAGE_SIZE);
  const pagedPosts = posts.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  // 현재 페이지 게시글의 댓글 수 일괄 조회
  useEffect(() => {
    const postIds = pagedPosts.map((p) => p._id).join(",");
    if (!postIds) return;

    CommentAPI.RCommentCounts({ query: { posts: postIds } })
      .then(({ counts }) => {
        setCommentCounts((prev) => ({ ...prev, ...counts }));
      })
      .catch(console.error);
  }, [page, posts]);

  const handleCommentCountChange = useCallback(
    (postId: string, delta: number, absolute?: number) => {
      setCommentCounts((prev) => ({
        ...prev,
        [postId]: absolute !== undefined ? absolute : (prev[postId] || 0) + delta,
      }));
    },
    []
  );

  if (posts.length === 0) {
    return <div className={style.empty}>{i18n.t("boards:blog.empty")}</div>;
  }

  return (
    <div className={style.container}>
      {pagedPosts.map((post) => (
        <PostStreamCard
          key={post._id}
          post={post}
          board={board}
          commentCount={commentCounts[post._id] || 0}
          onClickPost={onClickPost}
          onCommentCountChange={handleCommentCountChange}
        />
      ))}

      {totalPages > 1 && (
        <div className={style.pagination}>
          <button
            className={style.pageBtn}
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            {i18n.t("boards:blog.prev")}
          </button>
          {Array.from({ length: totalPages }, (_, i) => (
            <button
              key={i}
              className={`${style.pageBtn} ${
                i === page ? style.pageBtnActive : ""
              }`}
              onClick={() => setPage(i)}
            >
              {i + 1}
            </button>
          ))}
          <button
            className={style.pageBtn}
            disabled={page === totalPages - 1}
            onClick={() => setPage(page + 1)}
          >
            {i18n.t("boards:blog.next")}
          </button>
        </div>
      )}
    </div>
  );
};

export default PostBlogView;
