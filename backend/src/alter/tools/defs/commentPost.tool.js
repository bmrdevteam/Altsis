/**
 * 보드 글에 댓글(또는 댓글에 답글) 달기. 확인 카드를 누른 뒤에만 저장한다.
 *
 * 학생이 공지 댓글로 물은 것에 답하는 일은 교사가 글을 열어 직접 써야 했다
 * (2026-12-12 네 기둥 평가: post.comment 닿지 않음). 저장은 화면과 같은 comments.create를
 * 같은 사용자로 불러 댓글 권한(보드 구성원) 검사가 화면과 같다. 화면은 글 열람 권한을 따로 보지 않지만
 * Alter는 볼 수 있는 글(canUserSeePost)에만 단다.
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { quoteWith } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { boardLabel, pickBoard } from "../lib/boardTargets.js";
import {
  chars,
  findPosts,
  ID_RE,
  idText,
  loadComments,
  loadReadableBoards,
  oneLine,
  pickPost,
  titleHitCounts,
  postPath,
  squash,
  visiblePosts,
} from "../lib/boardPosts.js";
import { callController } from "../lib/controllerCall.js";

const CONTENT_MAX = 2000;

const input = z
  .object({
    post: z.string().trim().max(120).optional().describe("댓글을 달 글의 제목(일부) 또는 id. 비우면 지금 연 글"),
    board: z.string().trim().max(80).optional().describe("보드 이름. 비우면 지금 연 보드"),
    content: z.string().trim().min(1).max(CONTENT_MAX).describe("댓글 내용(사용자 이름으로 그대로 올라감)"),
    replyTo: z.string().trim().max(80).optional().describe("답글이면 그 댓글 쓴 사람 이름이나 댓글 글 일부"),
  })
  .strict();

/** 댓글을 달 글: id, 제목, 또는 지금 연 글. */
const choosePost = async (ctx, data) => {
  const scopeAll = await loadReadableBoards(ctx);
  if (!scopeAll.length) return { error: "댓글을 달 수 있는 보드가 없습니다(보드 구성원만 댓글을 답니다)." };
  let scope = scopeAll;
  const pageBoard = idText(ctx.pageContext?.boardId);
  if (data.board) {
    const picked = pickBoard(scopeAll.map((entry) => entry.board), data.board, null);
    if (!picked.board) {
      const names = scopeAll.slice(0, 12).map((entry) => `「${boardLabel(entry.board)}」`).join(", ");
      return { error: `${quoteWith(data.board.slice(0, 40), "이/가")} 맞는 보드를 고르지 못했습니다. 볼 수 있는 보드: ${names}.` };
    }
    scope = scopeAll.filter((entry) => idText(entry.board) === idText(picked.board));
  } else if (pageBoard) {
    const here = scopeAll.filter((entry) => idText(entry.board) === pageBoard);
    if (here.length) scope = here;
  }
  const want = data.post || idText(ctx.pageContext?.postId);
  if (!want) return { error: "어느 글에 댓글을 달지 post에 글 제목을 넣어 다시 부르세요." };
  const boardIds = scope.map((entry) => entry.board._id);
  const byId = ID_RE.test(String(want));
  const found = visiblePosts(await findPosts(ctx, byId ? { _id: want, board: { $in: boardIds } } : { board: { $in: boardIds } }, byId ? 1 : 200), scope, ctx);
  if (byId) return found.length ? { hit: found[0] } : { error: "그 글을 찾지 못했거나 볼 권한이 없습니다." };
  return pickPost(found, want, { openId: idText(ctx.pageContext?.postId), counts: await titleHitCounts(ctx, found, want) });
};

/** 답글 대상 댓글: 쓴 사람 이름이나 댓글 글 일부로 하나를 고른다. */
const chooseParent = (rows, replyTo) => {
  const text = squash(replyTo);
  const hits = rows.filter((row) => squash(row.authorName) === text || squash(row.content).includes(text));
  const named = hits.filter((row) => squash(row.authorName) === text);
  const pool = named.length ? named : hits;
  if (pool.length === 1) return { parent: pool[0] };
  if (!pool.length) return { error: `${quoteWith(replyTo.slice(0, 40), "이/가")} 맞는 댓글이 없습니다. read_board_posts로 댓글을 읽고 다시 부르세요.` };
  return {
    error: `맞는 댓글이 ${pool.length}개입니다. 어느 댓글인지 사용자에게 물으세요: ${pool
      .slice(0, 5)
      .map((row) => `${row.authorName || "이름 없음"}「${oneLine(row.content, 30)}」`)
      .join(", ")}.`,
  };
};

const plan = async (ctx, data) => {
  const picked = await choosePost(ctx, data);
  if (picked.error) return { error: picked.error };
  const { post, entry } = picked.hit;
  let parent = null;
  if (data.replyTo) {
    const { rows } = await loadComments(ctx, post);
    const chosen = chooseParent(rows, data.replyTo);
    if (chosen.error) return { error: chosen.error };
    parent = chosen.parent;
  }
  const where = `「${boardLabel(entry.board)}」 보드의 「${post.title}」`;
  const to = parent ? `, ${parent.authorName || "이름 없음"} 댓글 「${oneLine(parent.content, 30)}」에 답글을` : "에 댓글을";
  // 댓글은 초안이 아니다. 글이 비공개면 글과 함께 나만 보고, 글을 공개하면 구성원에게도 보인다(#799).
  const who = post.isDraft
    ? "이 글이 아직 비공개(나만 보는 글)라 이 댓글도 지금은 나만 보고, 글을 공개하면 구성원에게 함께 보입니다."
    : "달면 이 글을 볼 수 있는 구성원에게 바로 보입니다.";
  return {
    summary: `${where}${to} 답니다(${chars(data.content)}자): "${oneLine(data.content, 60)}". ${who}`,
    input: { ...data, board: idText(entry.board), post: idText(post), ...(parent ? { replyTo: idText(parent) } : {}) },
    post,
    entry,
  };
};

const controllers = async (ctx) => ctx.deps?.commentControllers || (await import("../../../controllers/comments.js"));

export default defineTool({
  name: "comment_post",
  label: "댓글 달기",
  activity: "댓글 다는 중",
  description: "볼 수 있는 보드 글에 댓글이나 답글을 답니다. 확인 카드를 누르면 사용자 이름으로 올라갑니다.",
  input,
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "boards",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: true,
    requiredRoles: ["owner", "admin", "manager", "teacher", "student"],
    costTier: "low",
  },
  promptHints: ["보드 글 댓글·답글: comment_post."],
  include: (deps = {}) => wantsBoardWork(deps, "board"),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error };
    return { summary: result.summary, input: result.input };
  },
  async commit(ctx, data) {
    // 카드를 만든 뒤 글이 지워졌거나 볼 수 없게 되었으면 달지 않는다(id로 다시 고른다).
    const picked = await choosePost(ctx, { post: data.post, board: data.board });
    if (picked.error) throw new AlterError("FORBIDDEN", 403, picked.error);
    const { post, entry } = picked.hit;
    const api = await controllers(ctx);
    await callController(api.create, {
      user: ctx.user,
      body: { post: idText(post), content: data.content, ...(data.replyTo && ID_RE.test(data.replyTo) ? { parentComment: data.replyTo } : {}) },
      label: "댓글 달기",
      forbidden: "이 글에 댓글을 달 권한이 없습니다(보드 구성원만 댓글을 답니다).",
    });
    return {
      summary: `「${post.title}」에 ${data.replyTo ? "답글을" : "댓글을"} 달았습니다.`,
      links: [{ kind: "page", title: `「${String(post.title).slice(0, 30)}」 열기`, path: postPath(idText(entry.board), idText(post)) }],
      refresh: "boards",
    };
  },
});
