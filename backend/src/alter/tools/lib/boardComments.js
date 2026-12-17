/**
 * 고치거나 지울 댓글 하나를 고른다. 글을 알면 그 글의 댓글에서, 모르면 내가 볼 수 있는 글들의 댓글 본문에서 찾는다.
 *
 * 전에는 댓글을 고르는 길이 답글 대상(작성자 이름·본문 일부)뿐이라 "시험 댓글 지워 줘"가 댓글을 찾고도
 * 글 전체 삭제를 되물었다(#823). 후보는 화면과 같은 권한(댓글 작성자 또는 보드 학교 관리자)을 통과한 것만 남긴다.
 */

import { quoteWith } from "../../core/particle.js";
import { canChangeComment } from "../../policy/postManageAccess.js";
import { escapeRegex, findPosts, ID_RE, idText, loadComments, loadReadableBoards, oneLine, squash, visiblePosts } from "./boardPosts.js";
import { groundedChoice } from "./targets.js";

const SEARCH_MAX = 60;

/** 본문 일부로 댓글을 찾는다(띄어쓰기는 느슨하게). 시험에서는 ctx.deps.searchComments. */
const searchComments = async (ctx, text, postIds) => {
  if (ctx.deps?.searchComments) return ctx.deps.searchComments(text, postIds);
  const { Comment } = await import("../../../models/index.js");
  const pattern = escapeRegex(String(text).trim()).replace(/\s+/g, "\\s*");
  return Comment(ctx.academyId)
    .find({ isActive: true, post: { $in: postIds }, ...(pattern ? { content: { $regex: pattern, $options: "i" } } : {}) })
    .select("post content author authorName createdAt parentComment")
    .sort({ createdAt: -1 })
    .limit(SEARCH_MAX)
    .lean();
};

const commentLine = (row) => `${row.authorName || "이름 없음"} 「${oneLine(row.content, 40)}」${row.postTitle ? ` (글 「${oneLine(row.postTitle, 30)}」)` : ""} id ${idText(row)}`;

/** 후보 중 하나: id → 작성자 이름 그대로 → 본문 일부. 여럿이면 내 댓글을 먼저, 그래도 여럿이면 묻는다. */
export const pickComment = (rows, query, user) => {
  const text = squash(query);
  if (ID_RE.test(String(query || ""))) {
    const one = rows.find((row) => idText(row) === String(query));
    return one ? { comment: one } : { error: "그 댓글을 찾지 못했거나 고칠 권한이 없습니다." };
  }
  const named = rows.filter((row) => squash(row.authorName) === text);
  let hits = named.length ? named : rows.filter((row) => !text || squash(row.content).includes(text));
  if (!hits.length && text) hits = rows.filter((row) => text.includes(squash(row.content)) && squash(row.content).length >= 4);
  if (hits.length > 1) {
    const mine = hits.filter((row) => idText(row.author) === idText(user));
    if (mine.length === 1) hits = mine;
  }
  if (hits.length === 1) return { comment: hits[0] };
  if (!hits.length) {
    const near = rows.slice(0, 6).map(commentLine).join("\n");
    return { error: `${quoteWith(String(query || "").slice(0, 40), "이/가")} 맞는 댓글을 찾지 못했습니다.${near ? ` 고칠 수 있는 댓글:\n${near}` : ""}` };
  }
  return {
    error: `맞는 댓글이 ${hits.length}개입니다. 사용자에게 물어 고른 댓글의 id를 comment에 넣어 다시 부르세요(ask_user 보기마다 ref에 댓글 id):\n${hits.slice(0, 6).map(commentLine).join("\n")}`,
  };
};

/** 내가 볼 수 있는 글들에서 고칠 수 있는 댓글(본문 일부로 찾음, 빈 말이면 최근 것). 글 제목을 붙인다. */
const changeableAcross = async (ctx, query) => {
  const scope = await loadReadableBoards(ctx);
  if (!scope.length) return { error: "볼 수 있는 보드가 없습니다." };
  const posts = visiblePosts(await findPosts(ctx, { board: { $in: scope.map((entry) => entry.board._id) } }, 300), scope, ctx);
  const byPost = new Map(posts.map((hit) => [idText(hit.post), hit]));
  const found = (await searchComments(ctx, ID_RE.test(String(query)) ? "" : query, [...byPost.keys()]))
    .map((row) => ({ row, hit: byPost.get(idText(row.post)) }))
    .filter(({ row, hit }) => hit && canChangeComment(ctx.user, row, hit.entry.board))
    .map(({ row, hit }) => ({ ...row, postTitle: hit.post.title }));
  return { found, byPost };
};

/**
 * 고른 글에 내 댓글이 없을 때, 다른 글에 단 내 댓글을 후보로 준다. 「그 글에 단 내 댓글 고쳐 줘」를 문맥 없이 받으면
 * 모델이 화면 목록의 맨 위 글을 「그 글」로 정해 「댓글이 없어 고칠 수 없습니다」로 끝냈다(#1834). 되묻게 후보를 준다.
 */
const myCommentsElsewhere = async (ctx, post) => {
  const across = await changeableAcross(ctx, "");
  const mine = (across.found || []).filter((row) => idText(row.author) === idText(ctx.user) && idText(row.post) !== idText(post));
  if (!mine.length) return "";
  return ` 다른 글에 단 내 댓글이 있습니다. 「그 글」이 어느 글인지 사용자에게 물어 고른 댓글의 id를 comment에 넣어 다시 부르세요(ask_user 보기마다 ref에 댓글 id):\n${mine.slice(0, 6).map(commentLine).join("\n")}`;
};

/**
 * 고른 댓글이 사용자 말에 근거가 없고 같은 글에 고칠 수 있는 댓글이 여럿이면 후보로 묻는다(#1834 재검증: 내 댓글 2개가 달린 글에서
 * 「아까 내가 남긴 것 중 하나를 '…'로 바꿔줘」에 모델이 첫 댓글 id를 골라 카드를 만듦). 글 고르기(postPick)와 같은 계약(targets.groundedChoice).
 * 이름은 쓴 사람과 본문: 사용자가 쓴 사람이나 본문 낱말을 말했으면 그것에 맞는 댓글만 후보로 센다.
 */
const ungroundedComment = (ctx, comment, rows) =>
  groundedChoice(rows, comment, {
    what: "댓글",
    nameOf: (row) => `${row.authorName || ""} ${row.content || ""}`,
    idOf: idText,
    lineOf: commentLine,
    again: "comment_post의 comment에 그 댓글 id를 넣어",
    said: ctx.decideForMe ? "" : `${ctx.userMessage ?? ""} ${ctx.taskRequest ?? ""}`.trim(),
    seen: ctx.priorAnswer || "",
  });

/**
 * 고치거나 지울 수 있는 댓글 하나와 그 글. postHit을 주면 그 글 안에서만 고른다.
 * @returns {Promise<{comment?, post?, entry?, error?: string}>}
 */
export const chooseChangeableComment = async (ctx, query, postHit = null) => {
  if (postHit) {
    const { post, entry } = postHit;
    const { rows } = await loadComments(ctx, post);
    const mine = rows.filter((row) => canChangeComment(ctx.user, row, entry.board));
    if (!mine.length) {
      return { error: `「${post.title}」에는 고치거나 지울 수 있는 댓글이 없습니다(댓글 작성자와 학교 관리자만 고칩니다).${await myCommentsElsewhere(ctx, post)}` };
    }
    const picked = pickComment(mine, query, ctx.user);
    if (picked.error) return picked;
    return ungroundedComment(ctx, picked.comment, mine) || { comment: picked.comment, post, entry };
  }
  if (!String(query || "").trim()) return { error: "어느 댓글인지 comment에 댓글 본문 일부를, post에 글 제목을 넣어 다시 부르세요." };
  const across = await changeableAcross(ctx, query);
  if (across.error) return across;
  const picked = pickComment(across.found, query, ctx.user);
  if (picked.error) return picked;
  const hit = across.byPost.get(idText(picked.comment.post));
  const { rows } = await loadComments(ctx, hit.post);
  const same = rows.filter((row) => canChangeComment(ctx.user, row, hit.entry.board)).map((row) => ({ ...row, postTitle: hit.post.title }));
  return ungroundedComment(ctx, picked.comment, same) || { comment: picked.comment, post: hit.post, entry: hit.entry };
};
