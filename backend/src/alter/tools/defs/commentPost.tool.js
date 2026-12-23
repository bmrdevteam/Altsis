/**
 * 보드 글의 댓글: 달기(답글 포함), 내 댓글 고치기, 지우기. 확인 카드를 누른 뒤에만 저장한다.
 *
 * 처음에는 달기만 있어 "댓글 고쳐 줘"가 새 댓글 달기로 바뀌었고(#822), "댓글 지워 줘"는 댓글을 찾고도
 * 글 전체 삭제를 되물었다(#823). 지금은 댓글 하나를 집어(tools/lib/boardComments.js) 그 댓글만 고치거나 지운다.
 * 저장은 화면과 같은 comments.create·update·remove를 같은 사용자로 부른다. 화면은 글 열람 권한을 따로 보지 않지만
 * Alter는 볼 수 있는 글(canUserSeePost)의 댓글만 다루고, 고치기·지우기는 작성자 또는 보드 학교 관리자만(policy/postManageAccess.js).
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { quoteWith } from "../../core/particle.js";
import { twinTail } from "../lib/postTwins.js";
import { canChangeComment } from "../../policy/postManageAccess.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { boardLabel } from "../lib/boardTargets.js";
import { chooseChangeableComment } from "../lib/boardComments.js";
import { chars, chooseReadablePost, ID_RE, idText, loadComments, oneLine, postPath, squash } from "../lib/boardPosts.js";
import { callController } from "../lib/controllerCall.js";
import { targetError } from "../lib/targets.js";
import { isLive, readComment } from "../lib/savedRead.js";
import { say, sayAs, sayJoin } from "../../core/say.js";

const CONTENT_MAX = 2000;

const input = z
  .object({
    action: z.enum(["create", "edit", "delete"]).default("create").describe("create 댓글·답글 달기, edit 있는 댓글 고치기, delete 댓글 하나 지우기(글은 그대로)"),
    post: z.string().trim().max(120).optional().describe("글 제목(일부) 또는 id. 비우면 지금 연 글. edit·delete에서 모르면 비우고 comment로 찾음"),
    board: z.string().trim().max(80).optional().describe("보드 이름. 비우면 지금 연 보드"),
    content: z.string().trim().min(1).max(CONTENT_MAX).optional().describe("create·edit의 댓글 내용(사용자 이름으로 그대로 올라감)"),
    replyTo: z.string().trim().max(80).optional().describe("create에서 답글이면 그 댓글 쓴 사람 이름이나 댓글 글 일부"),
    comment: z.string().trim().max(120).optional().describe("edit·delete할 댓글의 본문 일부, 쓴 사람 이름, 또는 id"),
  })
  .strict();

const POST_EMPTY = "댓글을 달 수 있는 보드가 없습니다(보드 구성원만 댓글을 답니다).";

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

const planCreate = async (ctx, data) => {
  if (!data.content) return { error: "댓글 내용을 content에 넣어 다시 부르세요." };
  const picked = await chooseReadablePost(ctx, data, { what: "어느 글에 댓글을 달지", empty: POST_EMPTY });
  if (picked.error) return { error: picked.error, ask: picked.ask };
  const { post, entry } = picked.hit;
  let parent = null;
  if (data.replyTo) {
    const { rows } = await loadComments(ctx, post);
    const chosen = chooseParent(rows, data.replyTo);
    if (chosen.error) return { error: chosen.error };
    parent = chosen.parent;
  }
  const where = `「${boardLabel(entry.board)}」 보드의 「${post.title}」${twinTail(post)}`;
  const to = parent ? `, ${parent.authorName || "이름 없음"} 댓글 「${oneLine(parent.content, 30)}」에 답글을` : "에 댓글을";
  // 댓글은 초안이 아니다. 글이 비공개면 글과 함께 나만 보고, 글을 공개하면 구성원에게도 보인다(#799).
  const who = say(post.isDraft ? "say.note.commentPrivate" : "say.note.commentVisible").text;
  // 요약 = 틀 문장 + 누가 보는지(사실). 글은 그대로, 조각의 종류는 옆에(같은 제목 덧말이 붙으면 틀 문장은 원문으로 보인다).
  const told = { board: boardLabel(entry.board), title: post.title, n: chars(data.content), content: oneLine(data.content, 60) };
  const head = `${where}${to} 답니다(${chars(data.content)}자): "${oneLine(data.content, 60)}".`;
  if (!twinTail(post)) sayAs(head, parent ? "say.summary.replyAdd" : "say.summary.commentAdd", parent ? { ...told, author: parent.authorName || "이름 없음", parent: oneLine(parent.content, 30) } : told);
  return {
    summary: sayJoin([head, who], " "),
    input: { ...data, action: "create", board: idText(entry.board), post: idText(post), ...(parent ? { replyTo: idText(parent) } : {}) },
  };
};

const planChange = async (ctx, data) => {
  if (data.action === "edit" && !data.content) return { error: "고친 댓글 내용을 content에 넣어 다시 부르세요." };
  let postHit = null;
  if (data.post || (!data.comment && ctx.pageContext?.postId)) {
    const picked = await chooseReadablePost(ctx, data, { what: "어느 글의 댓글인지", empty: POST_EMPTY });
    if (picked.error) return { error: picked.error, ask: picked.ask };
    postHit = picked.hit;
  }
  const chosen = await chooseChangeableComment(ctx, data.comment || "", postHit);
  if (chosen.error) return targetError(ctx, chosen);
  const { comment, post, entry } = chosen;
  const who = comment.authorName || "이름 없음";
  const where = `「${boardLabel(entry.board)}」 보드 「${post.title}」${twinTail(post)}의 ${who} 댓글 「${oneLine(comment.content, 40)}」`;
  const told = { board: boardLabel(entry.board), title: post.title, author: who, comment: oneLine(comment.content, 40) };
  if (data.action === "edit") {
    if (squash(comment.content) === squash(data.content)) return { same: true, summary: `${where}: 이미 그 내용입니다. 카드를 만들지 않았습니다.` };
    const head = `${where} 내용을 다음으로 고칩니다: "${oneLine(data.content, 60)}".`;
    if (!twinTail(post)) sayAs(head, "say.summary.commentEdit", { ...told, content: oneLine(data.content, 60) });
    return {
      summary: sayJoin([head, say("say.note.commentOthersKept").text], " "),
      input: { action: "edit", post: idText(post), board: idText(entry.board), comment: idText(comment), content: data.content },
    };
  }
  const head = `${where} 하나만 지웁니다.`;
  if (!twinTail(post)) sayAs(head, "say.summary.commentDelete", told);
  return {
    summary: sayJoin([head, say("say.note.commentOnlyThis").text], " "),
    input: { action: "delete", post: idText(post), board: idText(entry.board), comment: idText(comment) },
  };
};

const controllers = async (ctx) => ctx.deps?.commentControllers || (await import("../../../controllers/comments.js"));

export default defineTool({
  name: "comment_post", mcp: "off",
  label: "댓글",
  activity: "댓글 다루는 중",
  description:
    "볼 수 있는 보드 글에 댓글·답글을 달고(create), 있는 댓글 하나를 고치거나(edit) 지웁니다(delete, 글은 그대로). 확인 카드를 누르면 사용자 이름으로 저장됩니다.",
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
  promptHints: ["보드 글 댓글 달기·고치기·지우기: comment_post."],
  include: (deps = {}) => wantsBoardWork(deps, "board"),
  async propose(ctx, data) {
    const result = data.action === "edit" || data.action === "delete" ? await planChange(ctx, data) : await planCreate(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error, ...(result.ask ? { ask: result.ask } : {}) };
    if (result.same) return { read: true, summary: result.summary };
    return { summary: result.summary, input: result.input };
  },
  async commit(ctx, data) {
    // 카드를 만든 뒤 글이 지워졌거나 볼 수 없게 되었으면 하지 않는다(id로 다시 고른다).
    const picked = await chooseReadablePost(ctx, { post: data.post, board: data.board }, { empty: POST_EMPTY });
    if (picked.error) throw new AlterError("FORBIDDEN", 403, picked.error);
    const { post, entry } = picked.hit;
    const api = await controllers(ctx);
    const links = [{ kind: "page", title: `「${String(post.title).slice(0, 30)}」 열기`, path: postPath(idText(entry.board), idText(post)) }];
    if (data.action === "edit" || data.action === "delete") {
      const { rows } = await loadComments(ctx, post);
      const comment = rows.find((row) => idText(row) === String(data.comment));
      if (!comment || !canChangeComment(ctx.user, comment, entry.board)) {
        throw new AlterError("FORBIDDEN", 403, "그 댓글이 지워졌거나 고칠 권한이 없어졌습니다.");
      }
      const edit = data.action === "edit";
      await callController(edit ? api.update : api.remove, {
        user: ctx.user,
        params: { _id: idText(comment) },
        body: edit ? { content: data.content } : {},
        label: edit ? "댓글 고치기" : "댓글 지우기",
        forbidden: "댓글 작성자와 학교 관리자만 댓글을 고치거나 지울 수 있습니다.",
      });
      return {
        summary: say(edit ? "say.result.commentEdited" : "say.result.commentDeleted", { title: post.title }).text,
        links,
        refresh: "boards",
        expect: edit ? { id: idText(comment), content: data.content } : { id: idText(comment), gone: true },
      };
    }
    const made = await callController(api.create, {
      user: ctx.user,
      body: { post: idText(post), content: data.content, ...(data.replyTo && ID_RE.test(data.replyTo) ? { parentComment: data.replyTo } : {}) },
      label: "댓글 달기",
      forbidden: "이 글에 댓글을 달 권한이 없습니다(보드 구성원만 댓글을 답니다).",
    });
    const id = idText(made?.comment);
    return {
      summary: say(data.replyTo ? "say.result.replied" : "say.result.commented", { title: post.title }).text,
      links,
      refresh: "boards",
      ...(id ? { expect: { id, content: data.content } } : {}),
    };
  },
  // 저장 뒤 다시 읽기(#879): 단 댓글·고친 댓글은 내용이 저장한 대로, 지운 댓글은 더 보이지 않는지.
  async verify(ctx, data, done) {
    const expect = done?.expect;
    if (!expect?.id) return null;
    const comment = await readComment(ctx.academyId, expect.id);
    if (expect.gone) return isLive(comment) ? { ok: false, note: "지운 댓글이 아직 있습니다." } : { ok: true };
    if (!isLive(comment)) return { ok: false, note: "댓글을 글에서 찾지 못했습니다." };
    return comment.content === expect.content ? { ok: true } : { ok: false, note: "저장된 댓글 내용이 요청과 다릅니다." };
  },
});
