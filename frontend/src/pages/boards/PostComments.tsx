import { useEffect, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { formatDateTime } from "i18n/format";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TComment } from "types/comment";
import { replyParentId, threadComments, TThreadedComment } from "./commentThread";
import splitStyle from "./altBoard/docsSplit.module.scss";
import { profileBackground } from "utils/avatarFallback";
import { shownLoginId } from "utils/personId";
import style from "./postComments.module.scss";

type Props = {
  postId: string;
  comments: TComment[];
  currentUserId?: string;
  /** 남의 댓글도 고치고 지울 수 있는 관리자 */
  isManager: boolean;
  /** 방금 바뀐 댓글을 바로 보인다 */
  onComments: (change: (prev: TComment[]) => TComment[]) => void;
  /** 그사이 다른 사람이 단 댓글까지 다시 읽는다 */
  onReload: () => void;
};

/** 문서 아래의 댓글: 목록(답글은 한 단계 들여 쓴다)과 쓰는 칸 */
const PostComments = ({ postId, comments, currentUserId, isManager, onComments, onReload }: Props) => {
  const { t } = useTranslation("boards");
  const { CommentAPI } = useAPIv2();
  const [text, setText] = useState("");
  // 답글을 달 원 댓글(#799). null이면 글에 다는 댓글.
  const [replyTarget, setReplyTarget] = useState<{ _id: string; authorName: string } | null>(null);
  const [editing, setEditing] = useState<{ _id: string; content: string } | null>(null);
  const [busy, setBusy] = useState(false);
  /** 방금 등록한 댓글. 붙박이 쓰는 칸에 가리지 않는 자리까지 민다. */
  const [addedId, setAddedId] = useState<string>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const addedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (addedId) addedRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [addedId]);

  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
      onReload();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  const submit = () =>
    run(async () => {
      const { comment } = await CommentAPI.CComment({
        data: { post: postId, content: text.trim(), ...(replyTarget ? { parentComment: replyTarget._id } : {}) },
      });
      onComments((prev) => [...prev, comment]);
      setAddedId(comment._id);
      setText("");
      setReplyTarget(null);
    });

  const saveEdit = ({ _id, content }: { _id: string; content: string }) =>
    run(async () => {
      const { comment } = await CommentAPI.UComment({ params: { _id }, data: { content: content.trim() } });
      onComments((prev) => prev.map((one) => (one._id === _id ? comment : one)));
      setEditing(null);
    });

  const remove = (_id: string) => {
    if (!window.confirm(t("postView.commentDeleteConfirm"))) return;
    void run(async () => {
      await CommentAPI.DComment({ params: { _id } });
      onComments((prev) => prev.filter((one) => one._id !== _id));
    });
  };

  const startReply = (comment: TThreadedComment) => {
    const parentId = replyParentId(comment, comments);
    const parent = comments.find((row) => row._id === parentId);
    setReplyTarget({ _id: parentId, authorName: parent?.authorName || comment.authorName });
    inputRef.current?.focus();
  };

  const inputLabel = replyTarget ? t("postView.reply") : t("postView.comment");

  return (
    <section className={style.comments}>
      <h3 className={splitStyle.commentsTitle}>
        <Trans t={t} i18nKey="postView.comments" values={{ n: comments.length }} components={{ s: <span className={splitStyle.docFaint} /> }} />
      </h3>

      {/* 입력 칸은 이 상자 안에서만 화면 아래에 붙는다. 제목(댓글 수)을 덮지 않게 제목은 밖에 둔다(#2488) */}
      <div>
        <div className={style.list}>
          {threadComments(comments).map((comment) => (
            <div
              key={comment._id}
              ref={comment._id === addedId ? addedRef : undefined}
              className={`${style.comment} ${comment.depth ? style.reply : ""}`}
            >
              {comment.depth === 1 && (
                <div className={style.replyTo}>
                  ↳ {comment.replyTo ? t("postView.replyTo", { name: comment.replyTo }) : t("postView.replyToDeleted")}
                </div>
              )}
              <div className={style.head}>
                <span className={style.face} style={profileBackground(comment.authorProfile, comment.authorName, comment.author)} aria-hidden />
                <div className={style.who}>
                  <b>{comment.authorName}</b>
                  {shownLoginId({ user: comment.author, userId: comment.authorId }) && <span>({comment.authorId})</span>}
                  <time dateTime={comment.createdAt}>{formatDateTime(comment.createdAt)}</time>
                </div>
                {editing?._id !== comment._id && (
                  <div className={style.actions}>
                    <button type="button" className={style.action} onClick={() => startReply(comment)}>
                      {t("postView.reply")}
                    </button>
                    {(isManager || currentUserId === comment.author) && (
                      <>
                        <button type="button" className={style.action} onClick={() => setEditing({ _id: comment._id, content: comment.content })}>
                          {t("postView.edit")}
                        </button>
                        <button type="button" className={style.action} onClick={() => remove(comment._id)}>
                          {t("postView.delete")}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {editing?._id === comment._id ? (
                <div className={splitStyle.commentForm}>
                  <textarea
                    className={splitStyle.commentInput}
                    aria-label={t("postView.comment")}
                    rows={3}
                    value={editing.content}
                    autoFocus
                    onChange={(e) => setEditing({ _id: comment._id, content: e.target.value })}
                  />
                  <button type="button" className={style.action} onClick={() => setEditing(null)}>
                    {t("compose.cancel")}
                  </button>
                  <button type="button" className={splitStyle.primaryBtnSm} disabled={busy || !editing.content.trim()} onClick={() => void saveEdit(editing)}>
                    {t("compose.save")}
                  </button>
                </div>
              ) : (
                <p className={style.content}>{comment.content}</p>
              )}
            </div>
          ))}
        </div>

        <div className={`${splitStyle.commentForm} ${splitStyle.commentDock} ${style.composer}`}>
          {replyTarget && (
            <div className={style.replying}>
              ↳ {t("postView.replying", { name: replyTarget.authorName })}
              <button type="button" className={style.action} onClick={() => setReplyTarget(null)}>
                {t("compose.cancel")}
              </button>
            </div>
          )}
          <textarea
            ref={inputRef}
            className={splitStyle.commentInput}
            placeholder={inputLabel}
            aria-label={inputLabel}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="button" className={splitStyle.primaryBtnSm} onClick={() => void submit()} disabled={busy || !text.trim()}>
            {t("postView.submit")}
          </button>
        </div>
      </div>
    </section>
  );
};

export default PostComments;
