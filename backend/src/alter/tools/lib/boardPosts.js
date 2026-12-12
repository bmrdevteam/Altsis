/**
 * 보드 글을 읽고 댓글을 다는 도구가 함께 쓰는 것: 내가 볼 수 있는 보드와 글을 화면과 같은 규칙으로 고른다.
 * 보드는 내가 구성원인 것(isBoardMember, 댓글 권한도 같다), 글은 열람 권한(canUserSeePost)을 통과한 것.
 */

import { canUserSeePost, getUserRoleInSeason, isBoardMember } from "../../../services/boards.js";
import { quoteWith } from "../../core/particle.js";
import { boardLabel, loadManageableBoards } from "./boardTargets.js";
import { seoulLabel } from "./wallTime.js";

const COMMENT_MAX = 20;
export const ID_RE = /^[a-f0-9]{24}$/i;

export const idText = (value) => String(value?._id ?? value ?? "");
export const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const postPath = (boardId, postId) => `/boards/${encodeURIComponent(String(boardId))}/post/${encodeURIComponent(String(postId))}`;
export const chars = (text) => String(String(text || "").length).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
export const dayOf = (value) => (value ? seoulLabel(value).replace(/\s\d{2}:\d{2}$/, "") : "");
export const oneLine = (text, max) => {
  const line = String(text || "").replace(/[#>*`_]+/g, "").replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max)}…` : line;
};

/** 찾은 말 둘레의 짧은 본문 조각. */
export const snippet = (content, query) => {
  const text = String(content || "").replace(/\s+/g, " ");
  if (!query) return oneLine(text, 60);
  const at = text.toLowerCase().indexOf(String(query).toLowerCase());
  if (at < 0) return oneLine(text, 60);
  const start = Math.max(0, at - 25);
  return `${start > 0 ? "…" : ""}${oneLine(text.slice(start, at + query.length + 35), 80)}`;
};

/** 내가 구성원인 보드와, 보드마다 글 열람 판정에 쓸 이번 학기 역할. */
export const loadReadableBoards = async (ctx) => {
  if (ctx.deps?.loadReadableBoards) return ctx.deps.loadReadableBoards(ctx);
  const roles = new Map();
  const all = await loadManageableBoards(ctx, { check: () => true });
  const readable = [];
  for (const board of all) {
    const key = String(board.schoolId || "");
    if (!roles.has(key)) roles.set(key, await getUserRoleInSeason(ctx.academyId, board.schoolId, ctx.user));
    const role = roles.get(key);
    if (isBoardMember(board, ctx.user, role)) readable.push({ board, role });
  }
  return readable;
};

export const findPosts = async (ctx, filter, limit) => {
  if (ctx.deps?.findPosts) return ctx.deps.findPosts(filter, limit);
  const { Post } = await import("../../../models/index.js");
  return Post(ctx.academyId)
    .find({ ...filter, isActive: true })
    .select("board title content isDraft isPinned author authorId authorName permissionRead viewCount createdAt updatedAt")
    .sort({ isPinned: -1, createdAt: -1 })
    .limit(limit)
    .lean();
};

export const loadComments = async (ctx, post) => {
  if (ctx.deps?.loadComments) return ctx.deps.loadComments(post);
  const { Comment } = await import("../../../models/index.js");
  const query = { post: post._id, isActive: true };
  const [count, rows] = await Promise.all([
    Comment(ctx.academyId).countDocuments(query),
    Comment(ctx.academyId).find(query).select("content authorName createdAt").sort({ createdAt: -1 }).limit(COMMENT_MAX).lean(),
  ]);
  return { count, rows: rows.reverse() };
};

/** 열람 권한을 통과한 글만, 어느 보드의 글인지 붙여 돌려준다. */
export const visiblePosts = (rows, scope, ctx) => {
  const byId = new Map(scope.map((entry) => [idText(entry.board), entry]));
  return rows
    .map((post) => ({ post, entry: byId.get(idText(post.board)) }))
    .filter(({ post, entry }) => entry && canUserSeePost(post, ctx.user, entry.role));
};

/**
 * 글마다 살아 있는 댓글 수(한 번에 센다). 목록에 댓글 수가 없어 "댓글 달린 글"을 물으면 모델이 0으로 답하거나
 * 글마다 열어 봤다(2026-12-12 햇살중 측정: 목록 댓글 0). 시험에서는 ctx.deps.countComments.
 * @returns {Promise<Map<string, number>>}
 */
export const countComments = async (ctx, postIds = []) => {
  if (!postIds.length) return new Map();
  if (ctx.deps?.countComments) return ctx.deps.countComments(postIds);
  const { Comment } = await import("../../../models/index.js");
  const rows = await Comment(ctx.academyId).aggregate([
    { $match: { post: { $in: postIds }, isActive: true } },
    { $group: { _id: "$post", n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [idText(row._id), Number(row.n) || 0]));
};

export const listLine = ({ post, entry, comments }, query) => {
  const bits = [`「${post.title}」`, boardLabel(entry.board), post.authorName || "", dayOf(post.createdAt)];
  if (post.isDraft) bits.push("비공개 초안");
  if (post.isPinned) bits.push("고정");
  // 센 경우에만 적는다(0개도 적어 "댓글 없음"이 사실로 남게).
  if (Number.isFinite(comments)) bits.push(`댓글 ${comments}개`);
  if (Number(post.viewCount) > 0) bits.push(`조회 ${Number(post.viewCount)}회`);
  const lead = snippet(post.content, query);
  return `- ${bits.filter(Boolean).join(" · ")}${lead ? `: ${lead}` : ""}`;
};

/** 글 하나 고르기: id, 지금 연 글, 제목(정확히 같은 것 먼저, 다음 포함). */
export const pickPost = (found, want) => {
  const text = squash(want);
  const exact = found.filter(({ post }) => squash(post.title) === text);
  const hits = exact.length ? exact : found.filter(({ post }) => squash(post.title).includes(text));
  if (hits.length === 1) return { hit: hits[0] };
  if (!hits.length) return { error: `${quoteWith(String(want).slice(0, 40), "이/가")} 제목에 들어간 글을 찾지 못했습니다. query로 본문에서 찾아 보세요.` };
  return { error: `제목이 비슷한 글이 ${hits.length}개입니다. 어느 글인지 사용자에게 물으세요:\n${hits.slice(0, 6).map((one) => listLine(one)).join("\n")}` };
};


/**
 * 이 글을 볼 수 있는 사람(화면의 읽기 대상). 읽음 기록은 없어서 "누가 읽었는지"는 알 수 없고 조회수만 있다.
 * permissionRead.users가 있으면 그 사람들만, 없으면 보드 구성원 전체(getPostReaders와 같은 규칙).
 */
export const audienceLine = (post) => {
  if (post.isDraft) return "볼 수 있는 사람: 작성자만(비공개 초안)";
  const users = Array.isArray(post.permissionRead?.users) ? post.permissionRead.users : [];
  if (!users.length) return "볼 수 있는 사람: 보드 구성원 전체";
  const names = users.map((one) => one?.userName || one?.userId).filter(Boolean);
  return `볼 수 있는 사람: ${users.length}명만(${names.slice(0, 8).join(", ")}${names.length > 8 ? ` 외 ${names.length - 8}명` : ""})`;
};
