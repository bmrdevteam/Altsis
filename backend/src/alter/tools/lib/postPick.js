/**
 * write_post가 고칠 글 하나를 고른다. 글 수정 API와 같은 규칙(services/postEditAccess.js)으로 찾는다:
 * 내 글 전부, 학교 관리자면 그 보드 학교의 공개 글도. 공개 상태 바꾸기·옮기기는 글쓴이만 한다.
 * 2026-12-16 #1311: 관리자가 남의 공개 글 제목을 고치라고 하자 "작성자가 본인이 아니어서 고칠 수 없다"고 했다.
 */

import { editablePostQuery, isPostAuthor } from "../../../services/postEditAccess.js";
import { particle, quoteWith } from "../../core/particle.js";
import { boardLabel } from "./boardTargets.js";
import { pointsAtOpenPost } from "../../routing/rules/pointsAtOpen.js";
import { groundedChoice } from "./targets.js";
import { markTwins, twinTail } from "./postTwins.js";

export { pointsAtOpenPost, twinTail };

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();

/** 이 보드에서 고칠 수 있는 글(최근에 바뀐 것부터 30개). */
export const loadEditablePosts = async (ctx, board) => {
  if (ctx.deps?.loadMyPosts) return ctx.deps.loadMyPosts(board);
  const { Post } = await import("../../../models/index.js");
  return Post(ctx.academyId)
    .find({ board: board._id, isActive: { $ne: false }, ...editablePostQuery(ctx.user, board) })
    .select("title content isDraft isPinned category permissionRead updatedAt author authorName docSource attachments.key")
    .sort({ updatedAt: -1 })
    .limit(30)
    .lean();
};

/** 내가 쓴 글인가. 글쓴이를 모르는 행(시험 대역)은 내 글로 본다. */
export const isMyPost = (ctx, post) => !post?.author || isPostAuthor(ctx.user, post);

const writerOf = (post) => {
  const who = post.authorName ? `${post.authorName} 선생님` : "다른 사람";
  return `${who}${particle(who, "이/가")}`;
};

/** 남의 글이면 카드에 붙일 말: 누가 썼고 학교 관리자로 고친다. */
export const otherWriterNote = (ctx, post) => (isMyPost(ctx, post) ? "" : ` ${writerOf(post)} 쓴 글이라 학교 관리자로 고칩니다.`);

/** 공개 상태 바꾸기·옮기기는 글쓴이만. 남의 글이면 그 까닭. */
export const writerOnlyError = (ctx, post) =>
  isMyPost(ctx, post)
    ? ""
    : `${quoteWith(post.title, "은/는")} ${writerOf(post)} 쓴 글입니다. 공개·비공개 바꾸기와 옮기기는 글쓴이만 할 수 있습니다. 제목·본문 고치기는 학교 관리자로 할 수 있습니다.`;


/** 일마다 고를 수 있는 글: 공개는 내 비공개 글, 비공개로 돌리기는 내 공개 글. */
const SCOPES = {
  publish: (ctx, post) => isMyPost(ctx, post) && post.isDraft,
  unpublish: (ctx, post) => isMyPost(ctx, post) && !post.isDraft,
};

/**
 * 고칠 글 하나. 고른 글이 사용자 말에 근거가 없고(제목을 말하지 않음) 그 일에 맞는 글이 여럿이면 후보로 묻는다
 * (#1312 재검증: 「그 글 공개해 줘」에 비공개 글 셋 중 하나를 골라 공개 카드를 만듦). 지금 연 글은 묻지 않는다.
 * @param {{ action?: string }} [options]
 */
export const choosePost = async (ctx, board, query, { action = "" } = {}) => {
  const posts = await loadEditablePosts(ctx, board);
  const found = findPost(ctx, board, posts, query, action);
  // 같은 제목 글이 있으면 카드가 어느 글인지 밝히게 표시해 둔다(#2146, lib/postTwins.js).
  if (found.post) markTwins(found.post, posts, ctx.pageContext?.postId, ctx);
  if (!found.post || idText(found.post) === String(ctx.pageContext?.postId || "")) return found;
  const scope = SCOPES[action] ? posts.filter((post) => SCOPES[action](ctx, post)) : posts.filter((post) => isMyPost(ctx, post));
  const loose = groundedChoice(scope, found.post, {
    what: "글", nameOf: (post) => post.title, idOf: idText, again: "write_post의 post에 그 글 id를 넣어", missing: asNewPost(action),
    said: ctx.decideForMe ? "" : `${ctx.userMessage ?? ""} ${ctx.taskRequest ?? ""}`.trim(), seen: ctx.priorAnswer || "",
  });
  if (loose?.post) markTwins(loose.post, posts, ctx.pageContext?.postId, ctx);
  return loose || found;
};

/** 공개할 글을 못 찾으면 그 제목은 새 글일 수 있다(#1757 50R: 「… 글을 공개로 올려 줘」에 제목을 되물음). */
const asNewPost = (action) =>
  action === "publish" ? " 이 제목의 새 글을 공개로 올리라는 뜻일 수 있다고 함께 알리고, 그렇다면 action create로 title·content를 넣어 부르세요(본문을 말하지 않았으면 본문만 물으세요)." : "";

/** "이 글"이면 지금 연 글, 제목으로 찾고, 제목이 없으면 지금 연 글, 그것도 아니면 내가 가장 최근에 고친 글. */
const findPost = (ctx, board, posts, query, action = "") => {
  const openId = String(ctx.pageContext?.postId || "");
  if (openId && pointsAtOpenPost(ctx.userMessage ?? ctx.message)) {
    const open = posts.find((post) => idText(post) === openId);
    if (open) return { post: open };
    return { error: "지금 연 글은 고칠 수 없는 글입니다. 내 글이거나, 학교 관리자일 때 공개된 글만 고칠 수 있습니다." };
  }
  if (!posts.length) return { error: `「${boardLabel(board)}」 보드에 고칠 수 있는 글이 없습니다.` };
  if (!query) {
    // 글 화면에서 부르면 지금 연 글을 고른다.
    const open = posts.find((post) => idText(post) === openId);
    if (open) return { post: open };
    const mine = posts.filter((post) => isMyPost(ctx, post));
    return mine.length ? { post: mine[0], guessed: mine.length > 1 } : { error: "어느 글인지 사용자에게 물으세요." };
  }
  if (/^[a-f0-9]{24}$/i.test(query)) {
    const byId = posts.find((post) => idText(post) === query);
    return byId ? { post: byId } : { error: `「${boardLabel(board)}」 보드에서 그 글을 찾지 못했거나 고칠 수 없는 글입니다.` };
  }
  const text = squash(query);
  const exact = posts.filter((post) => squash(post.title) === text);
  const hits = exact.length ? exact : posts.filter((post) => squash(post.title).includes(text));
  if (hits.length === 1) return { post: hits[0] };
  const names = (hits.length ? hits : posts).slice(0, 6).map((post) => `「${post.title}」`).join(", ");
  return { error: hits.length ? `어느 글인지 사용자에게 물으세요: ${names}.` : `${quoteWith(query, "이/가")} 들어간 고칠 수 있는 글이 없습니다. 고칠 수 있는 글: ${names}.${asNewPost(action)}` };
};

/**
 * 옮길 후보를 보일 때 함께 줄 글과 그 글의 사정. 글을 못 골랐거나 내 글이 아니면 [null, 까닭](#1261 21라운드).
 * @returns {[object|null, string]}
 */
export const movable = (ctx, found) => {
  const why = found?.error || writerOnlyError(ctx, found?.post) || "";
  return why ? [null, why] : [found.post, ""];
};
