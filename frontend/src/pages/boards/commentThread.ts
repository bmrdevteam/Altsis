import { TComment } from "types/comment";

/**
 * 댓글을 원 댓글 바로 밑에 답글이 오도록 늘어놓는다(#799).
 * 서버는 답글을 parentComment로 잇지만 화면은 작성 순서대로만 늘어놓아, 어느 댓글의 답인지 알 수 없었다.
 * 답글은 한 단계만 들여 쓴다. 답글에 단 답글도 그 원 댓글 묶음 안에 둔다.
 */
export type TThreadedComment = TComment & {
  depth: 0 | 1;
  /** 답글이면 원 댓글 쓴 사람 이름. 원 댓글이 지워졌으면 "". */
  replyTo?: string;
};

const time = (comment: TComment) => new Date(comment.createdAt).getTime() || 0;

export const threadComments = (comments: TComment[]): TThreadedComment[] => {
  const byId = new Map(comments.map((comment) => [comment._id, comment]));
  const rootOf = (comment: TComment): TComment | undefined => {
    let current: TComment | undefined = comment;
    const seen = new Set<string>();
    while (current?.parentComment) {
      if (seen.has(current._id)) return undefined;
      seen.add(current._id);
      const parent = byId.get(current.parentComment);
      if (!parent) return undefined;
      current = parent;
    }
    return current;
  };
  const replies = new Map<string, TComment[]>();
  const orphans: TComment[] = [];
  for (const comment of comments) {
    if (!comment.parentComment) continue;
    const root = rootOf(comment);
    if (!root || root._id === comment._id) {
      orphans.push(comment);
      continue;
    }
    replies.set(root._id, [...(replies.get(root._id) || []), comment]);
  }
  const out: TThreadedComment[] = [];
  for (const comment of comments) {
    if (comment.parentComment) continue;
    out.push({ ...comment, depth: 0 });
    for (const reply of (replies.get(comment._id) || []).sort((a, b) => time(a) - time(b))) {
      out.push({ ...reply, depth: 1, replyTo: byId.get(reply.parentComment || "")?.authorName || "" });
    }
  }
  for (const orphan of orphans) out.push({ ...orphan, depth: 1, replyTo: "" });
  return out;
};

/** 답글을 달 원 댓글 id. 답글에 답하면 그 묶음의 원 댓글로 잇는다(한 단계 들여쓰기). */
export const replyParentId = (comment: TThreadedComment, all: TComment[]): string => {
  if (!comment.parentComment) return comment._id;
  const byId = new Map(all.map((row) => [row._id, row]));
  let current: TComment | undefined = comment;
  const seen = new Set<string>();
  while (current?.parentComment && byId.has(current.parentComment) && !seen.has(current._id)) {
    seen.add(current._id);
    current = byId.get(current.parentComment);
  }
  return current?._id || comment._id;
};
