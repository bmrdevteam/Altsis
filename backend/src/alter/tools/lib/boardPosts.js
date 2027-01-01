/**
 * 보드 글을 읽고 댓글을 다는 도구가 함께 쓰는 것: 내가 볼 수 있는 보드와 글을 화면과 같은 규칙으로 고른다.
 * 보드는 화면과 같은 보드 접근 판정(services/boardAccess.js: 학기 보드는 그 학기 등록, 구성원이면 댓글도 같다),
 * 글은 열람 권한(canUserSeePost)을 통과한 것.
 */

import { readLineAs } from "../../core/sayLine.js";
import { canUserSeePost } from "../../../services/boards.js";
import { boardAccessJudge } from "../../../services/boardAccess.js";
import { withPostVisibilityFields } from "../../../services/postVisibilityFields.js";
import { quoteWith } from "../../core/particle.js";
import { boardLabel, isOffList, loadManageableBoards, pickBoard } from "./boardTargets.js";
import { missingBoardAsk } from "./saidBoard.js";
import { markTwins } from "./postTwins.js";
import { wallLabel } from "./wallTime.js";

const COMMENT_MAX = 20;
export const ID_RE = /^[a-f0-9]{24}$/i;

export const idText = (value) => String(value?._id ?? value ?? "");
export const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export { postPath } from "./screenPaths.js";
export const chars = (text) => String(String(text || "").length).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
export const dayOf = (value, at) => (value ? wallLabel(value, at).replace(/\s\d{2}:\d{2}$/, "") : "");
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

/** 고를 보드 이름 목록: 보드 목록 화면에 있는 보드만(관리자가 주소로만 여는 보드는 이름도 내밀지 않음, #1189). */
export const boardNames = (scopeAll) => {
  const shown = scopeAll.filter((entry) => !isOffList(entry.board));
  return (shown.length ? shown : scopeAll).slice(0, 12).map((entry) => `「${boardLabel(entry.board)}」`).join(", ");
};

/** 내가 읽을 수 있는 보드와, 보드마다 글 열람 판정에 쓸 역할(학기 보드는 그 학기의 역할). 화면과 같은 판정이다. */
export const loadReadableBoards = async (ctx) => {
  if (ctx.deps?.loadReadableBoards) return ctx.deps.loadReadableBoards(ctx);
  const judge = boardAccessJudge(ctx.academyId, ctx.user);
  const all = await loadManageableBoards(ctx, { check: () => true });
  const readable = [];
  for (const board of all) {
    const { canRead, role } = await judge(board);
    if (canRead) readable.push({ board, role });
  }
  return readable;
};

/** 보드 하나의 문서 탭 글 수·안 읽은 글 수(배지와 같은 셈, services/boardPostCounts.js, #1699). */
export const countBoardPosts = async (ctx, entry) => {
  // 보드를 시험 deps로 받았으면 셈도 deps에서 받는다(없으면 null, 줄을 붙이지 않음).
  if (ctx.deps?.loadReadableBoards) return ctx.deps.countBoardPosts ? ctx.deps.countBoardPosts(entry) : null;
  const { boardPostCounts } = await import("../../../services/boardPostCounts.js");
  return boardPostCounts(ctx.academyId, entry.board, ctx.user, entry.role);
};

/** 보드 하나의 활동 탭 활동 수(read_activity와 같은 규칙). 시험 deps에 없으면 null. */
export const countBoardActivities = async (ctx, entry) => {
  if (ctx.deps?.loadReadableBoards) return ctx.deps.countBoardActivities ? ctx.deps.countBoardActivities(entry) : null;
  const { boardActivityPairs } = await import("./activityPairs.js");
  const { visible } = await boardActivityPairs({ academyId: ctx.academyId, user: ctx.user, boards: [entry.board] });
  return visible.length;
};

/** 글마다 작성자 말고 읽은 사람 수·내가 읽었는지(services/boardPostCounts.js postReaders, #1759). 시험 deps에 없으면 null. */
export const countReaders = async (ctx, posts = []) => {
  if (!posts.length) return new Map();
  if (ctx.deps?.loadReadableBoards || ctx.deps?.findPosts) return ctx.deps.countReaders ? ctx.deps.countReaders(posts) : null;
  const { postReaders } = await import("../../../services/boardPostCounts.js");
  return postReaders(ctx.academyId, posts, ctx.user);
};

/** 목록 한 줄 뒤에 붙이는 읽음 사실. 초안은 작성자만 볼 수 있어 다른 사람이 읽을 수 없다. */
export const readerBits = (post, readers) => {
  const one = readers?.get(idText(post));
  if (!one) return "";
  const others = post.isDraft ? "작성자 말고 읽은 사람 0명(작성자만 볼 수 있음)" : `작성자 말고 읽은 사람 ${one.others}명`;
  return `${others} · ${one.mine ? "나는 읽음" : "나는 안 읽음"}`;
};

/**
 * 글 찾기. 기본은 보드 화면처럼 고정 글 먼저다. 목록(최근 글)은 newest로 고정 글도 날짜순에 섞는다:
 * 고정 글이 앞에 오면 「최신순 5개」에 오늘 글이 빠지고 예전 고정 글이 들어갔다(#888).
 */
export const findPosts = async (ctx, filter, limit, { newest = false } = {}) => {
  if (ctx.deps?.findPosts) return ctx.deps.findPosts(filter, limit, { newest });
  const { Post } = await import("../../../models/index.js");
  return Post(ctx.academyId)
    .find({ ...filter, isActive: true })
    // 열람 판정 필드는 앱이 정한 목록을 그대로 더한다(손으로 적은 목록이 targetAudience를 빠뜨렸었다).
    .select(withPostVisibilityFields("title content isPinned authorName viewCount createdAt updatedAt"))
    .sort(newest ? { createdAt: -1 } : { isPinned: -1, createdAt: -1 })
    .limit(limit)
    .lean();
};

/** 글이 올라온 한국 시각 "2026년 12월 13일 (일) 07:20". 같은 날 같은 제목 글을 시각으로 가른다(#888). */
export const postedAt = (value, at) => (value ? wallLabel(value, at) : "");

export const loadComments = async (ctx, post) => {
  if (ctx.deps?.loadComments) return ctx.deps.loadComments(post);
  const { Comment } = await import("../../../models/index.js");
  const query = { post: post._id, isActive: true };
  const [count, rows] = await Promise.all([
    Comment(ctx.academyId).countDocuments(query),
    Comment(ctx.academyId).find(query).select("content author authorName createdAt parentComment").sort({ createdAt: -1 }).limit(COMMENT_MAX).lean(),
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

export const listLine = ({ post, entry, comments, readers }, query, at) => {
  const bits = [`「${post.title}」`, boardLabel(entry.board), post.authorName || "", postedAt(post.createdAt, at)];
  if (post.isDraft) bits.push("비공개 초안");
  if (post.isPinned) bits.push("고정");
  // 센 경우에만 적는다(0개도 적어 "댓글 없음"이 사실로 남게).
  if (Number.isFinite(comments)) bits.push(`댓글 ${comments}개`);
  if (Number(post.viewCount) > 0) bits.push(`조회 ${Number(post.viewCount)}회`);
  bits.push(readerBits(post, readers));
  const lead = snippet(post.content, query);
  // id는 다시 부를 때 쓰는 값이다(사용자에게 보이지 않게 답에서 지운다: agent/outputCheck.js). 목록에서 고른 글을
  // 제목으로 다시 찾다가 같은 제목 글끼리 맴돌았다(#772: 13단계).
  return `- ${bits.filter(Boolean).join(" · ")}${lead ? `: ${lead}` : ""} (id ${idText(post)})`;
};

/**
 * 글 하나 고르기(제목). 정확히 같은 제목 먼저, 다음은 제목에 들어간 것.
 * 여럿이면 지금 연 글, 그다음 댓글이 달린 글만 볼 때(withComments) 댓글 있는 글로 좁힌다.
 * 그래도 여럿이거나 없으면 후보마다 댓글 수와 id를 적어 돌려준다. 모델은 사용자에게 물은 뒤 고른 글의 id로
 * 다시 부른다. 전에는 후보에 id가 없어 되묻기 답("댓글이 달린 글")을 다시 제목으로 찾으며 맴돌았다(#772).
 * @param {Array} found visiblePosts 결과
 * @param {string} want 제목(일부)
 * @param {{ openId?: string, counts?: Map<string, number>, withComments?: boolean }} [options]
 */
export const pickPost = (found, want, { openId = "", counts = null, withComments = false, at = undefined } = {}) => {
  const text = squash(want);
  const exact = found.filter(({ post }) => squash(post.title) === text);
  let hits = exact.length ? exact : found.filter(({ post }) => squash(post.title).includes(text));
  const withCount = (one) => (counts ? { ...one, comments: counts.get(idText(one.post)) ?? 0 } : one);
  if (hits.length > 1 && openId) {
    const open = hits.filter(({ post }) => idText(post) === String(openId));
    if (open.length === 1) hits = open;
  }
  if (hits.length > 1 && withComments && counts) {
    const commented = hits.filter(({ post }) => (counts.get(idText(post)) ?? 0) > 0);
    if (commented.length) hits = commented;
  }
  if (hits.length === 1) return { hit: hits[0] };
  if (!hits.length) {
    const near = found.slice(0, 6).map((one) => listLine(withCount(one), undefined, at)).join("\n");
    return {
      error: readLineAs(`${quoteWith(String(want).slice(0, 40), "이/가")} 제목에 들어간 글을 찾지 못했습니다. 고를 글의 id를 post에 넣거나 query로 본문에서 찾아 보세요.${near ? `\n최근 글:\n${near}` : ""}`, "read.postTitleNone", { query: String(want).slice(0, 40) }),
    };
  }
  return {
    error: readLineAs(`제목이 비슷한 글이 ${hits.length}개입니다. 사용자에게 물어 고른 글의 id를 post에 넣어 다시 부르세요(ask_user 보기마다 ref에 그 글의 id):\n${hits.slice(0, 6).map((one) => listLine(withCount(one))).join("\n")}`, "read.postTitleMany", { n: hits.length }),
  };
};

/** 제목 후보들의 댓글 수: 후보가 여럿일 때만 센다(하나면 바로 읽는다). */
export const titleHitCounts = async (ctx, found, want) => {
  const text = squash(want);
  const hits = found.filter(({ post }) => squash(post.title).includes(text));
  if (hits.length < 2) return null;
  return countComments(ctx, hits.slice(0, 20).map(({ post }) => post._id));
};

/**
 * 이 글을 볼 수 있는 사람(화면의 읽기 대상). 누가 읽었는지 이름은 주지 않고 읽은 사람 수만 따로 준다(countReaders).
 * permissionRead.users가 있으면 그 사람들만, 없으면 보드 구성원 전체(getPostReaders와 같은 규칙).
 */
export const audienceLine = (post) => {
  if (post.isDraft) return "볼 수 있는 사람: 작성자만(비공개 초안)";
  const users = Array.isArray(post.permissionRead?.users) ? post.permissionRead.users : [];
  if (!users.length) return "볼 수 있는 사람: 보드 구성원 전체";
  const names = users.map((one) => one?.userName || one?.userId).filter(Boolean);
  return `볼 수 있는 사람: ${users.length}명만(${names.slice(0, 8).join(", ")}${names.length > 8 ? ` 외 ${names.length - 8}명` : ""})`;
};

/**
 * 이번 요청의 글 하나: id, 제목, 또는 지금 연 글. 보드 이름을 주면 그 보드 안에서, 없으면 지금 연 보드를 먼저 본다.
 * 댓글 달기·고치기·지우기와 글 삭제·고정이 같은 규칙으로 글을 고르게 한 곳에 둔다.
 * @returns {Promise<{hit?: {post, entry}, error?: string}>}
 */
export const chooseReadablePost = async (ctx, { post: wanted, board }, { what = "어느 글인지", empty = "볼 수 있는 보드가 없습니다." } = {}) => {
  const scopeAll = await loadReadableBoards(ctx);
  if (!scopeAll.length) return { error: empty };
  let scope = scopeAll;
  const pageBoard = idText(ctx.pageContext?.boardId);
  // 사용자가 이름으로 짚은 보드가 없으면 고르는 카드(saidBoard.js). 카드를 누를 때(commit)는 id로 고르므로 걸리지 않는다.
  const said = !ID_RE.test(String(board || "")) && !ID_RE.test(String(wanted || "")) && pickBoard(scopeAll.map((entry) => entry.board), board, pageBoard, { message: ctx.userMessage }).said;
  if (said) {
    const { ask, summary } = missingBoardAsk(ctx, { phrase: said, candidates: scopeAll.map((entry) => entry.board), allowNew: false });
    return { error: summary, ...(ask ? { ask } : {}) };
  }
  if (board) {
    const picked = pickBoard(scopeAll.map((entry) => entry.board), board, null);
    if (!picked.board) {
      const names = boardNames(scopeAll);
      return { error: `${quoteWith(String(board).slice(0, 40), "이/가")} 맞는 보드를 고르지 못했습니다. 볼 수 있는 보드: ${names}.` };
    }
    scope = scopeAll.filter((entry) => idText(entry.board) === idText(picked.board));
  } else if (pageBoard) {
    const here = scopeAll.filter((entry) => idText(entry.board) === pageBoard);
    if (here.length) scope = here;
  }
  const want = wanted || idText(ctx.pageContext?.postId);
  if (!want) return { error: `${what} post에 글 제목을 넣어 다시 부르세요.` };
  const boardIds = scope.map((entry) => entry.board._id);
  const byId = ID_RE.test(String(want));
  const found = visiblePosts(await findPosts(ctx, byId ? { _id: want, board: { $in: boardIds } } : { board: { $in: boardIds } }, byId ? 1 : 200), scope, ctx);
  const openId = idText(ctx.pageContext?.postId);
  if (byId && !found.length) return { error: "그 글을 찾지 못했거나 볼 권한이 없습니다." };
  const picked = byId ? { hit: found[0] } : pickPost(found, want, { at: ctx, openId, counts: await titleHitCounts(ctx, found, want) });
  if (!picked.hit) return picked;
  // 같은 제목 글이 있으면 카드가 어느 글인지 밝히게 표시해 둔다(#2146, lib/postTwins.js).
  const { post, entry } = picked.hit;
  const kin = byId ? visiblePosts(await findPosts(ctx, { board: entry.board._id, title: post.title }, 10), scope, ctx) : found;
  markTwins(post, kin.map((one) => one.post), openId, ctx);
  return picked;
};
