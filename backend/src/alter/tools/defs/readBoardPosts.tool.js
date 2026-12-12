/**
 * 보드 글 찾기·읽기. 읽기만 하며 읽음 기록·조회수는 남기지 않는다.
 *
 * "기말고사 범위 공지 뭐라고 올렸지", "이 보드에 최근 글 뭐 있어"는 Alter가 보드 글을 읽지 못해
 * 화면 위치만 알려 주던 일이다(2026-12-12 네 기둥 평가: post.search 닿지 않음).
 * 볼 수 있는 범위는 화면과 같다: 이 학교의 보드 중 내가 구성원인 보드(isBoardMember), 그 안에서
 * 글 열람 권한(canUserSeePost, 비공개 초안은 작성자만)을 통과한 글.
 * 글 본문과 댓글은 남이 쓴 글이므로 untrustedOutput이다.
 */

import { z } from "zod";
import { canUserSeePost, getUserRoleInSeason, isBoardMember } from "../../../services/boards.js";
import { quoteWith } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { notInEvent } from "../lib/chatOnly.js";
import { boardLabel, loadManageableBoards, pickBoard } from "../lib/boardTargets.js";
import { seoulLabel } from "../lib/wallTime.js";

/** 한 글 본문을 보여 주는 길이. */
const READ_MAX = 6000;
const LIST_MAX = 10;
const COMMENT_MAX = 20;
const ID_RE = /^[a-f0-9]{24}$/i;

const input = z
  .object({
    board: z.string().trim().max(80).optional().describe("보드 이름. 비우면 지금 연 보드(없으면 볼 수 있는 모든 보드)"),
    query: z.string().trim().max(80).optional().describe("제목·본문에서 찾을 말. 비우면 최근 글 목록"),
    post: z.string().trim().max(120).optional().describe("본문과 댓글까지 읽을 글의 제목(일부) 또는 id"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const postPath = (boardId, postId) => `/boards/${encodeURIComponent(String(boardId))}/post/${encodeURIComponent(String(postId))}`;
const chars = (text) => String(String(text || "").length).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const dayOf = (value) => (value ? seoulLabel(value).replace(/\s\d{2}:\d{2}$/, "") : "");
const oneLine = (text, max) => {
  const line = String(text || "").replace(/[#>*`_]+/g, "").replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max)}…` : line;
};

/** 찾은 말 둘레의 짧은 본문 조각. */
const snippet = (content, query) => {
  const text = String(content || "").replace(/\s+/g, " ");
  if (!query) return oneLine(text, 60);
  const at = text.toLowerCase().indexOf(String(query).toLowerCase());
  if (at < 0) return oneLine(text, 60);
  const start = Math.max(0, at - 25);
  return `${start > 0 ? "…" : ""}${oneLine(text.slice(start, at + query.length + 35), 80)}`;
};

/** 내가 구성원인 보드와, 보드마다 글 열람 판정에 쓸 이번 학기 역할. */
const loadReadableBoards = async (ctx) => {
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

const findPosts = async (ctx, filter, limit) => {
  if (ctx.deps?.findPosts) return ctx.deps.findPosts(filter, limit);
  const { Post } = await import("../../../models/index.js");
  return Post(ctx.academyId)
    .find({ ...filter, isActive: true })
    .select("board title content isDraft isPinned author authorId authorName permissionRead createdAt updatedAt")
    .sort({ isPinned: -1, createdAt: -1 })
    .limit(limit)
    .lean();
};

const loadComments = async (ctx, post) => {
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
const visiblePosts = (rows, scope, ctx) => {
  const byId = new Map(scope.map((entry) => [idText(entry.board), entry]));
  return rows
    .map((post) => ({ post, entry: byId.get(idText(post.board)) }))
    .filter(({ post, entry }) => entry && canUserSeePost(post, ctx.user, entry.role));
};

const listLine = ({ post, entry }, query) => {
  const bits = [`「${post.title}」`, boardLabel(entry.board), post.authorName || "", dayOf(post.createdAt)];
  if (post.isDraft) bits.push("비공개 초안");
  if (post.isPinned) bits.push("고정");
  const lead = snippet(post.content, query);
  return `- ${bits.filter(Boolean).join(" · ")}${lead ? `: ${lead}` : ""}`;
};

const readOne = async (ctx, { post, entry }) => {
  const body = String(post.content || "");
  const shown = body.length > READ_MAX ? `${body.slice(0, READ_MAX)}\n…(뒤 ${chars(body.slice(READ_MAX))}자 생략)` : body;
  const { count, rows } = await loadComments(ctx, post);
  const comments = rows.map((row) => `- ${row.authorName || "이름 없음"}(${dayOf(row.createdAt)}): ${oneLine(row.content, 300)}`);
  const head = [
    `「${boardLabel(entry.board)}」 보드의 ${post.isDraft ? "비공개 초안" : "글"} 「${post.title}」`,
    `${post.authorName || "작성자 모름"} · ${dayOf(post.createdAt)} · 본문 ${chars(body)}자 · 댓글 ${count}개`,
  ].join("\n");
  const tail = count
    ? `\n댓글${count > rows.length ? `(최근 ${rows.length}개)` : ""}:\n${comments.join("\n")}`
    : "";
  return {
    summary: `${head}\n---\n${shown || "(본문 없음)"}\n---${tail}`,
    links: [{ kind: "page", title: `「${String(post.title).slice(0, 30)}」 열기`, path: postPath(idText(entry.board), idText(post)) }],
  };
};

/** 글 하나 고르기: id, 지금 연 글, 제목(정확히 같은 것 먼저, 다음 포함). */
const pickPost = (found, want) => {
  const text = squash(want);
  const exact = found.filter(({ post }) => squash(post.title) === text);
  const hits = exact.length ? exact : found.filter(({ post }) => squash(post.title).includes(text));
  if (hits.length === 1) return { hit: hits[0] };
  if (!hits.length) return { error: `${quoteWith(String(want).slice(0, 40), "이/가")} 제목에 들어간 글을 찾지 못했습니다. query로 본문에서 찾아 보세요.` };
  return { error: `제목이 비슷한 글이 ${hits.length}개입니다. 어느 글인지 사용자에게 물으세요:\n${hits.slice(0, 6).map((one) => listLine(one)).join("\n")}` };
};

export default defineTool({
  name: "read_board_posts",
  label: "보드 글 읽기",
  activity: "보드 글 읽는 중",
  description:
    "볼 수 있는 보드의 글을 찾고 읽습니다: 최근 글 목록, 제목·본문에서 말 찾기, 글 하나의 본문과 댓글. 읽기만 하며 읽음 표시를 남기지 않습니다.",
  input,
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "보드 글·공지 내용은 read_board_posts로 읽고 답합니다(위치 안내로 끝내지 않음).",
  ],
  // 남이 쓴 글로 도는 이벤트 실행에는 주지 않는다(보드 글은 남이 쓴 글이다).
  include: (deps = {}) => notInEvent(deps) && wantsBoardWork(deps, "board"),
  async handler(ctx, args = {}) {
    const scopeAll = await loadReadableBoards(ctx);
    if (!scopeAll.length) return { summary: "볼 수 있는 보드가 없습니다." };
    let scope = scopeAll;
    const pageBoard = idText(ctx.pageContext?.boardId);
    if (args.board) {
      const picked = pickBoard(
        scopeAll.map((entry) => entry.board),
        args.board,
        null
      );
      if (!picked.board) {
        const names = scopeAll.slice(0, 12).map((entry) => `「${boardLabel(entry.board)}」`).join(", ");
        const why = picked.missed ? `${quoteWith(args.board.slice(0, 40), "이/가")} 들어간 보드가 없습니다.` : "어느 보드인지 사용자에게 물으세요.";
        return { summary: `${why} 볼 수 있는 보드: ${names}.` };
      }
      scope = scopeAll.filter((entry) => idText(entry.board) === idText(picked.board));
    } else if (pageBoard && !args.query) {
      const here = scopeAll.filter((entry) => idText(entry.board) === pageBoard);
      if (here.length) scope = here;
    }
    const boardIds = scope.map((entry) => entry.board._id);

    // 글 하나 읽기: post에 제목·id, 또는 글 화면에서 찾을 말 없이 부를 때 지금 연 글.
    const openPost = !args.post && !args.query && idText(ctx.pageContext?.postId);
    const want = args.post || openPost;
    if (want) {
      const filter = ID_RE.test(String(want)) ? { _id: want, board: { $in: boardIds } } : { board: { $in: boardIds } };
      const found = visiblePosts(await findPosts(ctx, filter, ID_RE.test(String(want)) ? 1 : 200), scope, ctx);
      if (ID_RE.test(String(want))) {
        if (!found.length) return { summary: "그 글을 찾지 못했거나 볼 권한이 없습니다." };
        return readOne(ctx, found[0]);
      }
      const picked = pickPost(found, want);
      if (picked.error) return { summary: picked.error };
      return readOne(ctx, picked.hit);
    }

    const filter = { board: { $in: boardIds } };
    if (args.query) {
      const pattern = new RegExp(escapeRegex(args.query.replace(/\s+/g, " ")), "i");
      filter.$or = [{ title: pattern }, { content: pattern }];
    }
    const found = visiblePosts(await findPosts(ctx, filter, LIST_MAX * 3), scope, ctx).slice(0, LIST_MAX);
    const where = scope.length === 1 ? `「${boardLabel(scope[0].board)}」 보드` : `볼 수 있는 보드 ${scope.length}곳`;
    if (!found.length) {
      return { summary: args.query ? `${where}에서 ${quoteWith(args.query, "이/가")} 들어간 글을 찾지 못했습니다.` : `${where}에 글이 없습니다.` };
    }
    const head = args.query ? `${where}에서 ${quoteWith(args.query, "이/가")} 들어간 글 ${found.length}개` : `${where}의 최근 글 ${found.length}개`;
    return {
      summary: `${head}(본문까지 읽으려면 post에 제목):\n${found.map((one) => listLine(one, args.query)).join("\n")}`,
      ...(found.length === 1
        ? { links: [{ kind: "page", title: `「${String(found[0].post.title).slice(0, 30)}」 열기`, path: postPath(idText(found[0].entry.board), idText(found[0].post)) }] }
        : {}),
    };
  },
});
