/**
 * 보드에 글(문서) 쓰기와 내 글 고치기. 확인 카드를 누른 뒤에만 저장한다.
 *
 * 안내문·자료 글을 보드에 올리려면 교사가 보드의 문서 탭에서 직접 붙여 넣어야 했다
 * (2026-12-12 네 기둥 평가: post.write·post.edit 닿지 않음). 저장은 화면과 같은 posts.create·update를
 * 같은 사용자로 불러 작성 권한(isBoardWriter)·열람 범위 검증이 화면과 같다.
 * 새 글은 비공개 초안으로 만든다(화면 기본과 같음). 사용자가 이번 요청에서 공개로 올리라고 한 때만 공개로 만든다(#787). 비공개는 작성자만 보고 알림도 가지 않으며,
 * 공개는 교사가 글을 읽어 본 뒤 한다. 고치기는 내가 쓴 글만, 제목·본문만 바꾸고 공개 상태는 건드리지 않는다.
 * 공개·비공개 바꾸기(publish·unpublish)와 다른 보드로 옮기기(move)는 내가 쓴 글만, 카드를 누른 뒤에 한다.
 * "초안으로 올리고 읽어 본 뒤 공개"의 마지막 단계를 Alter가 못 해 화면의 「공개」·「비공개로」 버튼을 두고도
 * "안내에 없다"고 답했다(#773). 공개는 화면과 같은 posts.update라 보드 알림 설정대로 새 글 알림이 간다.
 */

import { z } from "zod";
import { isBoardWriter } from "../../../services/boards.js";
import { AlterError } from "../../core/errors.js";
import { particle, quoteWith } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { boardLabel, loadManageableBoards, pickBoard } from "../lib/boardTargets.js";
import { callController } from "../lib/controllerCall.js";

const TITLE_MAX = 120;
const CONTENT_MAX = 20000;
/** 고치려고 보여 주는 본문 길이. 넘으면 앞만 보이고 덧붙이기(append)를 쓰게 한다. */
const READ_MAX = 6000;

const input = z
  .object({
    action: z
      .enum(["create", "edit", "publish", "unpublish", "move"])
      .describe("create 새 글(비공개 초안, 공개하라고 했으면 publish), edit 내 글 고치기, publish 공개, unpublish 비공개로, move 다른 보드로 옮기기"),
    board: z.string().trim().max(80).optional().describe("보드 이름. 비우면 지금 연 보드"),
    post: z.string().trim().max(TITLE_MAX).optional().describe("create 말고: 내 글의 id 또는 제목(일부). 비우면 지금 연 글"),
    to: z.string().trim().max(80).optional().describe("move: 옮길 보드 이름"),
    title: z.string().trim().min(1).max(TITLE_MAX).optional().describe("create의 제목 또는 edit의 새 제목"),
    content: z.string().max(CONTENT_MAX).optional().describe("본문(마크다운). edit에서는 본문 전체를 바꿈"),
    append: z.string().max(CONTENT_MAX).optional().describe("edit: 본문 끝에 덧붙일 글"),
    publish: z
      .boolean()
      .optional()
      .describe("create: 사용자가 이번 요청에서 공개로 올리라고 분명히 말했을 때만 true(그 밖에는 비공개 초안)"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const postPath = (boardId, postId) => `/boards/${encodeURIComponent(String(boardId))}/post/${encodeURIComponent(String(postId))}`;
const stamp = (post) => {
  const time = post?.updatedAt ? new Date(post.updatedAt).getTime() : 0;
  return `${idText(post)}:${Number.isFinite(time) ? time : 0}`;
};

const loadBoards = (ctx) =>
  (ctx.deps?.loadWritableBoards ||
    ((one) => loadManageableBoards(one, { check: (board, user) => isBoardWriter(board, user, "teacher") })))(ctx);

const chooseBoard = async (ctx, name) => {
  const boards = await loadBoards(ctx);
  if (!boards.length) return { error: "글을 쓸 수 있는 보드가 없습니다. 보드 관리자에게 글쓴이 권한을 받아야 합니다." };
  const picked = pickBoard(boards, name, ctx.pageContext?.boardId, { message: ctx.userMessage ?? ctx.message ?? "" });
  if (picked.board) return { board: picked.board };
  const names = (picked.candidates || []).map((board) => `「${boardLabel(board)}」`).join(", ");
  if (picked.missed) return { error: `${quoteWith(String(name).slice(0, 40), "이/가")} 들어간, 글을 쓸 수 있는 보드가 없습니다. 쓸 수 있는 보드: ${names}.` };
  return { error: `어느 보드에 쓸지 사용자에게 물으세요: ${names}.` };
};

const loadMyPosts = async (ctx, board) => {
  if (ctx.deps?.loadMyPosts) return ctx.deps.loadMyPosts(board);
  const { Post } = await import("../../../models/index.js");
  return Post(ctx.academyId)
    .find({ board: board._id, author: ctx.user._id, isActive: { $ne: false } })
    .select("title content isDraft isPinned category permissionRead updatedAt")
    .sort({ updatedAt: -1 })
    .limit(30)
    .lean();
};

/**
 * 사용자가 지금 연 글을 가리켰는가("이 글", "지금 연 글", "현재 글"). 그러면 모델이 앞 대화의 다른 글 제목을
 * 넣어도 연 글을 고른다(#773: 연 글 대신 30분 전에 다룬 글을 "이 글"로 삼음). "그 글"은 앞 대화를 가리킬 수 있어 넣지 않는다.
 */
const THIS_POST_RE = /(?:^|[\s"'「(])(?:이|현재|지금\s*(?:연|열어\s*둔|보는|열린)|열어\s*둔|이\s*화면의?)\s*(?:글|게시물|게시글|공지)(?!자|씨)/;
export const pointsAtOpenPost = (message) => THIS_POST_RE.test(String(message || ""));

/** 고칠 글 하나: "이 글"이면 지금 연 글, 제목으로 찾고, 제목이 없으면 지금 연 글, 그것도 아니면 내가 가장 최근에 고친 글. */
const choosePost = async (ctx, board, query) => {
  const posts = await loadMyPosts(ctx, board);
  const openId = String(ctx.pageContext?.postId || "");
  if (openId && pointsAtOpenPost(ctx.userMessage ?? ctx.message)) {
    const open = posts.find((post) => idText(post) === openId);
    if (open) return { post: open };
    return { error: "지금 연 글은 내가 쓴 글이 아니라 고치거나 공개 상태를 바꿀 수 없습니다. 글쓴이만 할 수 있습니다." };
  }
  if (!posts.length) return { error: `「${boardLabel(board)}」 보드에 내가 쓴 글이 없습니다.` };
  if (!query) {
    // 글 화면에서 부르면 지금 연 글(내 글일 때)을 고른다.
    const open = posts.find((post) => idText(post) === String(ctx.pageContext?.postId || ""));
    if (open) return { post: open };
    return { post: posts[0], guessed: posts.length > 1 };
  }
  if (/^[a-f0-9]{24}$/i.test(query)) {
    const byId = posts.find((post) => idText(post) === query);
    return byId ? { post: byId } : { error: `「${boardLabel(board)}」 보드에서 그 글을 찾지 못했습니다. 내가 쓴 글만 다룰 수 있습니다.` };
  }
  const text = squash(query);
  const exact = posts.filter((post) => squash(post.title) === text);
  const hits = exact.length ? exact : posts.filter((post) => squash(post.title).includes(text));
  if (hits.length === 1) return { post: hits[0] };
  const names = (hits.length ? hits : posts).slice(0, 6).map((post) => `「${post.title}」`).join(", ");
  return { error: hits.length ? `어느 글인지 사용자에게 물으세요: ${names}.` : `${quoteWith(query, "이/가")} 들어간 내 글이 없습니다. 내 글: ${names}.` };
};

const monthDay = (value) => {
  const time = value ? new Date(value) : null;
  if (!time || Number.isNaN(time.getTime())) return "";
  const parts = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" }).formatToParts(time);
  const pick = (type) => parts.find((part) => part.type === type)?.value || "";
  return `${pick("month")}월 ${pick("day")}일`;
};

/**
 * 같은 보드에 같은 제목의 내 글이 있으면 카드에 밝힌다(#720). 같은 요청을 다시 보내면, 그 글 화면에 있으면서도
 * 같은 글이 하나 더 생겼고 카드 어디에도 그 말이 없었다. 새로 쓸지 그 글을 고칠지는 사용자가 카드를 보고 정한다.
 */
const sameTitlePost = async (ctx, board, data) => {
  let posts = [];
  try {
    posts = await loadMyPosts(ctx, board);
  } catch {
    return { card: "" };
  }
  const title = squash(data.title);
  const twin = (posts || []).find((post) => squash(post.title) === title);
  if (!twin) return { card: "" };
  const state = twin.isDraft ? "비공개 초안" : "공개된 글";
  const body = squash(twin.content) === squash(data.content) ? "본문도 같습니다" : "본문은 다릅니다";
  const when = monthDay(twin.updatedAt);
  const open = idText(twin) === String(ctx.pageContext?.postId || "") ? " 지금 연 글입니다." : "";
  return {
    card: ` 이 보드에 같은 제목으로 쓴 내 글이 이미 있습니다(${state}, ${when ? `마지막 수정 ${when}, ` : ""}${body}).${open} 누르면 같은 제목의 글이 하나 더 생깁니다.`,
    followUp: `같은 제목의 글이 이미 있다는 것을 답에 알리고, 새 글 대신 그 글을 고치길 원하면 write_post edit(post: 「${twin.title}」)로 바꿀 수 있다고 물으세요.`,
  };
};

const chars = (text) => String(String(text || "").length).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const lengthNote = (text) => `본문 ${chars(text)}자`;
const firstLine = (text) => {
  const line = String(text || "").split("\n").map((row) => row.replace(/^[#>*\-\s]+/, "").trim()).find(Boolean) || "";
  return line.length > 60 ? `${line.slice(0, 60)}…` : line;
};

/** 카드에 보일 한 줄: 마크다운 기호(머리 #, 목록 -, 굵게 **)를 걷고 40자로 자른다. */
const clip = (line) => {
  const plain = String(line).replace(/^(?:[#>*\-\s]+|\d+\.\s+)+/, "").replace(/\*\*|__|`/g, "").trim();
  return plain.length > 40 ? `${plain.slice(0, 40)}…` : plain;
};
const bodyLines = (text) => String(text || "").split("\n").map((line) => line.trim()).filter(Boolean);

/** 본문을 바꿀 때 카드에 적을 말: 바뀐 줄 수와 첫 곳. 사용자가 "그곳만" 바뀌는지 눌러 보기 전에 안다. */
const bodyChange = (before, after) => {
  const was = bodyLines(before);
  const now = bodyLines(after);
  const removed = was.filter((line) => !now.includes(line));
  const added = now.filter((line) => !was.includes(line));
  if (!removed.length && !added.length) return `본문 줄바꿈만 바뀜(${chars(before)}자 → ${chars(after)}자)`;
  const where = removed.length && added.length ? `"${clip(removed[0])}" → "${clip(added[0])}"` : removed.length ? `빠지는 줄 "${clip(removed[0])}"` : `새 줄 "${clip(added[0])}"`;
  const counts = [removed.length ? `${removed.length}줄 빠짐` : "", added.length ? `${added.length}줄 들어감` : ""].filter(Boolean).join(", ");
  return `본문 ${counts}(첫 곳 ${where}, ${chars(before)}자 → ${chars(after)}자)`;
};

const squashTitle = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const postTarget = (input = {}) =>
  input.action === "create" ? `create:${input.board}:${squashTitle(input.title)}` : `${input.action}:${input.post || ""}`;

const READ_BACK_MAX = 1500;
/** 저장한 글(제목·본문). 결과에 실을 때 쓴다. */
const savedPostText = (title, content) => {
  const body = String(content || "").trim();
  const shown = body.length > READ_BACK_MAX ? `${body.slice(0, READ_BACK_MAX)}…(뒤는 글에서)` : body || "(본문 없음)";
  return `저장된 글\n제목: ${String(title || "").trim()}\n본문:\n${shown}`;
};

const nextContent = (post, data) => {
  const base = data.content !== undefined ? data.content : String(post.content || "");
  return data.append ? `${base.replace(/\s+$/, "")}\n\n${data.append}` : base;
};

/** 공개하면 볼 사람: 읽을 사람을 정한 글은 그 사람들, 아니면 보드 구성원 전체. */
const audience = (post) => {
  const users = Array.isArray(post.permissionRead?.users) ? post.permissionRead.users : [];
  return users.length ? `지정한 ${users.length}명` : "보드 구성원 전체";
};

/** 새 글 알림이 켜져 있는지(화면 공개와 같은 판단). 모르면 null. */
const newPostAlerts = async (ctx, board) => {
  try {
    if (ctx.deps?.newPostAlerts) return await ctx.deps.newPostAlerts(board);
    const { isBoardNotificationEnabled } = await import("../../../services/notifications.js");
    return Boolean(await isBoardNotificationEnabled(ctx.academyId, board.school || board.schoolId, board, "newPost"));
  } catch {
    return null;
  }
};

/** 공개할 때 새 글 알림이 가는지 카드에 적을 말. */
const alertWordsFor = async (ctx, board) => {
  const alerts = await newPostAlerts(ctx, board);
  return alerts === true
    ? " 이 보드는 새 글 알림이 켜져 있어 볼 수 있는 사람에게 알림이 갑니다."
    : alerts === false
      ? " 이 보드는 새 글 알림이 꺼져 있어 알림은 가지 않습니다."
      : " 보드 알림 설정에 따라 새 글 알림이 갈 수 있습니다.";
};

/**
 * 사용자가 이번 요청에서 새 글을 공개로 올리라고 했는가(#787: "쓰고 공개로 바꿔 줘"가 비공개 초안으로만 남음).
 * 모델이 publish를 넣어도 사용자 말에 공개하라는 말이 없으면 비공개 초안으로 둔다. 비공개·공개 전·공개하지 말라는 말은 공개 아님.
 */
const PUBLISH_ASK_RE = /(?<!비)공개(?:\s*(?:로|글로|해|하|돼|되|된|까지|상태))|(?:게시|발행)(?:\s*(?:해|하))|모두(?:가|에게)\s*보이게/;
const PUBLISH_NOT_RE = /(공개\s*(?:하지|말|전|는\s*나중|는\s*아직|안\s*해|않))|비공개/;
export const asksToPublishNew = (request) => {
  const text = String(request || "");
  return PUBLISH_ASK_RE.test(text) && !PUBLISH_NOT_RE.test(text);
};

/** 공개·비공개 바꾸기와 옮기기의 카드. 모두 내 글만(choosePost가 내 글에서 고른다). */
const planStateChange = async (ctx, data, { board, post, label, guessed }) => {
  const title = `「${post.title}」`;
  const guess = guessed ? " 제목을 말하지 않아 가장 최근에 고친 내 글을 골랐습니다." : "";
  const input = { ...data, board: idText(board), post: idText(post) };
  if (data.action === "publish") {
    if (!post.isDraft) return { error: `${quoteWith(post.title, "은/는")} 이미 공개된 글입니다.` };
    const alertWords = await alertWordsFor(ctx, board);
    return {
      summary: `${label}의 비공개 초안 ${title}${particle(post.title, "을/를")} 공개합니다. 공개하면 ${audience(post)}${particle(audience(post), "이/가")} 볼 수 있습니다.${alertWords}${guess}`,
      input,
      pin: stamp(post),
    };
  }
  if (data.action === "unpublish") {
    if (post.isDraft) return { error: `${quoteWith(post.title, "은/는")} 이미 비공개 초안입니다.` };
    return {
      summary: `${label}의 공개된 글 ${title}${particle(post.title, "을/를")} 비공개로 바꿉니다. 나만 보게 되고, 읽음 기록이 지워져 다시 공개하면 모두에게 안 읽은 글로 보입니다. 댓글은 남습니다.${guess}`,
      input,
      pin: stamp(post),
    };
  }
  if (!data.to) return { error: "옮길 보드 이름(to)이 필요합니다." };
  const target = await chooseBoard(ctx, data.to);
  if (target.error) return { error: target.error.replace("어느 보드에 쓸지", "어느 보드로 옮길지") };
  const to = target.board;
  if (idText(to) === idText(board)) return { error: `${quoteWith(post.title, "은/는")} 이미 「${boardLabel(to)}」 보드에 있습니다.` };
  if (String(to._id).startsWith("course:")) return { error: "그 수업은 아직 수업 보드가 없습니다. 수업 화면에서 보드를 먼저 만들어야 합니다." };
  if (post.permissionRead?.users?.length) {
    return { error: `${quoteWith(post.title, "은/는")} 읽을 사람을 지정한 글이라 옮기지 않습니다(옮길 보드에 그 사람들이 없을 수 있음). 읽을 사람을 보드 전체로 바꾼 뒤 옮기거나 새 보드에 다시 쓰세요.` };
  }
  const state = post.isDraft ? "비공개 초안" : "공개된 글";
  const extra = [
    post.isDraft ? "" : `옮기면 「${boardLabel(to)}」 보드 구성원이 보며 새 글 알림은 가지 않습니다`,
    post.isPinned ? "공지 고정은 풀립니다" : "",
    post.category ? "분류는 비워집니다" : "",
  ].filter(Boolean);
  return {
    summary: `${label}의 ${state} ${title}${particle(post.title, "을/를")} 「${boardLabel(to)}」 보드로 옮깁니다. 댓글·조회수는 함께 옮겨지고 원래 보드에서는 사라집니다.${extra.length ? ` ${extra.join(", ")}.` : ""}${guess}`,
    input: { ...input, to: idText(to) },
    pin: stamp(post),
  };
};

/** 글을 다른 보드로 옮긴다: 내 글이고 두 보드 모두 내가 쓸 수 있을 때만. 공개 글이면 두 보드의 글 수도 고친다. */
const movePost = async (ctx, { post, from, to }) => {
  if (ctx.deps?.movePost) return ctx.deps.movePost({ post, from, to });
  const { Board, Post } = await import("../../../models/index.js");
  const moved = await Post(ctx.academyId).updateOne(
    { _id: post._id, author: ctx.user._id, board: from._id, isActive: { $ne: false } },
    { $set: { board: to._id, isPinned: false }, $unset: { category: "" } }
  );
  if (!moved.matchedCount) return false;
  if (!post.isDraft) {
    await Board(ctx.academyId).updateOne({ _id: from._id, postCount: { $gt: 0 } }, { $inc: { postCount: -1 } });
    await Board(ctx.academyId).updateOne({ _id: to._id }, { $inc: { postCount: 1 } });
  }
  return true;
};

/**
 * 보드를 말하지 않고 글 제목만 준 고치기·공개 바꾸기는 내 글이 있는 보드에서 찾는다(#773: 연 보드 목록에 있는
 * 글인데 어느 보드냐고 되물음). 제목이 한 보드에서만 맞으면 그 보드.
 */
const boardOfMyPost = async (ctx, query) => {
  const text = squash(query);
  if (!text || /^[a-f0-9]{24}$/i.test(query)) return undefined;
  const boards = (await loadBoards(ctx)).filter((one) => !String(one._id).startsWith("course:")).slice(0, 20);
  const found = [];
  for (const one of boards) {
    const posts = await loadMyPosts(ctx, one);
    if (posts.some((post) => squash(post.title).includes(text))) found.push(one);
  }
  return found.length === 1 ? found[0] : undefined;
};

const plan = async (ctx, data) => {
  // "이 글"이면 연 글의 보드(모델이 앞 대화의 보드 이름을 넣어도).
  const openPost = data.action !== "create" && ctx.pageContext?.postId && ctx.pageContext?.boardId && pointsAtOpenPost(ctx.userMessage ?? ctx.message);
  let chosen = await chooseBoard(ctx, openPost ? undefined : data.board);
  if (chosen.error && !data.board && data.action !== "create" && data.post) {
    const home = await boardOfMyPost(ctx, data.post);
    if (home) chosen = { board: home };
  }
  if (chosen.error) return { error: chosen.error };
  const { board } = chosen;
  const label = `「${boardLabel(board)}」 보드`;
  if (String(board._id).startsWith("course:")) return { error: "그 수업은 아직 수업 보드가 없습니다. 수업 화면에서 보드를 먼저 만들어야 합니다." };
  if (data.action === "create") {
    if (!data.title) return { error: "글 제목(title)이 필요합니다." };
    if (!String(data.content || "").trim()) return { error: "본문(content)이 필요합니다. 글 전체를 마크다운으로 넣으세요." };
    const lead = firstLine(data.content);
    const twin = await sameTitlePost(ctx, board, data);
    const shape = `${lengthNote(data.content)}${lead ? `, 첫 줄 "${lead}"` : ""}`;
    // 공개는 사용자 말이 정한다. 모델이 publish를 넣었어도 공개하라는 말이 없으면 초안으로 둔다.
    const publish = Boolean(data.publish) && asksToPublishNew(ctx?.taskRequest || ctx?.userMessage);
    const { publish: _asked, ...rest } = data;
    if (publish) {
      const alertWords = await alertWordsFor(ctx, board);
      return {
        summary: `${label}에 ${quoteWith(data.title, "을/를")} 공개 글로 올립니다(${shape}). 올리면 보드 구성원 전체가 볼 수 있습니다.${alertWords}${twin.card}`,
        ...(twin.followUp ? { followUp: twin.followUp } : {}),
        input: { ...rest, publish: true, board: idText(board) },
      };
    }
    return {
      summary: `${label}에 ${quoteWith(data.title, "을/를")} 비공개 초안으로 올립니다(${shape}). 공개하기 전에는 나만 보고 알림도 가지 않습니다.${twin.card}`,
      ...(twin.followUp ? { followUp: twin.followUp } : {}),
      input: { ...rest, board: idText(board) },
    };
  }
  const found = await choosePost(ctx, board, data.post);
  if (found.error) return { error: found.error };
  const { post } = found;
  if (data.action === "publish" || data.action === "unpublish" || data.action === "move") {
    return planStateChange(ctx, data, { board, post, label, guessed: found.guessed });
  }
  // 본문을 건드리는 고치기는 이번 턴에 그 글의 지금 본문을 먼저 보여 준다. 본문을 모르는 모델은 "호흡 설명만 바꿔 줘"를
  // 끝에 덧붙이기로 바꾸곤 한다(2026-12-12 햇살중 측정). 본문을 본 뒤에는 바꿀 곳을 고친 전체(content)인지 덧붙이기(append)인지 고른다.
  // 바꿀 것 없이 불러도 본문을 돌려준다. 턴 상태(writeTurn)가 없는 호출(시험·예약)은 그대로 진행한다.
  if (ctx.writeTurn && !ctx.writeTurn.seenPosts) ctx.writeTurn.seenPosts = new Set();
  const seen = ctx.writeTurn ? ctx.writeTurn.seenPosts : null;
  const touchesBody = data.content !== undefined || Boolean(data.append);
  if ((!data.title && !touchesBody) || (touchesBody && seen && !seen.has(stamp(post)))) {
    seen?.add(stamp(post));
    const body = String(post.content || "");
    const shown = body.length > READ_MAX ? `${body.slice(0, READ_MAX)}\n…(뒤 ${chars(body.slice(READ_MAX))}자 생략)` : body;
    return {
      read: true,
      summary: `${label}의 ${post.isDraft ? "비공개 초안" : "공개된 글"} 「${post.title}」 지금 본문입니다(${lengthNote(body)}). 아직 저장하지 않았습니다.\n---\n${shown || "(본문 없음)"}\n---\n사용자가 있는 내용을 바꾸라고 했으면 그곳만 고친 본문 전체를 content에, 끝에 더하라고 했으면 append에 담아 write_post edit를 다시 부르세요(post는 「${post.title}」).`,
    };
  }
  const bits = [];
  if (data.title && data.title !== post.title) bits.push(`제목 「${post.title}」 → 「${data.title}」`);
  if (data.content !== undefined) bits.push(bodyChange(post.content, nextContent(post, data)));
  if (data.append) bits.push(`본문 끝에 ${chars(data.append)}자 덧붙임`);
  if (!bits.length) return { error: "지금 글과 같아 바꿀 것이 없습니다." };
  const state = post.isDraft ? "비공개 초안" : "공개된 글";
  const guess = found.guessed ? " 제목을 말하지 않아 가장 최근에 고친 내 글을 골랐습니다." : "";
  return {
    summary: `${label}의 ${state} 「${post.title}」${particle(post.title, "을/를")} 고칩니다: ${bits.join(", ")}. 공개 상태는 그대로입니다.${guess}`,
    input: { ...data, board: idText(board), post: idText(post) },
    pin: stamp(post),
  };
};

const controllers = async (ctx) => ctx.deps?.postControllers || (await import("../../../controllers/posts.js"));

const writePost = defineTool({
  name: "write_post",
  label: "보드 글쓰기",
  activity: "보드에 글 올리는 중",
  description:
    "보드에 글(안내문·자료)을 비공개 초안으로 올리거나, 내가 쓴 글의 제목·본문 고치기·공개·비공개로 바꾸기·다른 보드로 옮기기를 합니다. 확인 카드를 누르면 저장됩니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "boards",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    costTier: "low",
  },
  promptHints: [
    "보드에 글 올리기·내 글 고치기·공개·비공개·옮기기: write_post(새 글은 비공개 초안, 사용자가 공개로 올리라고 했으면 publish: true). 내 글 일부를 바꿔 쓰려면 edit를 바꿀 것 없이 불러 본문을 먼저 보세요.",
  ],
  include: (deps = {}) => wantsBoardWork(deps, "board"),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.read) return { read: true, summary: result.summary };
    if (result.error) return { error: "INVALID_INPUT", summary: result.error };
    return {
      summary: result.summary,
      input: result.input,
      // 같은 대상이면 같은 카드에서 앞 항목을 바꾼다(#788: 같은 제목 새 글 초안이 카드에 두 번 담겨 두 번 저장됨).
      target: postTarget(result.input),
      ...(result.pin ? { pin: result.pin } : {}),
      ...(result.followUp ? { followUp: result.followUp } : {}),
    };
  },
  async commit(ctx, data, { pin } = {}) {
    const api = await controllers(ctx);
    const forbidden = "이 보드에 글을 쓸 권한이 없습니다. 보드 관리자에게 글쓴이 권한을 받아야 합니다.";
    const boards = await loadBoards(ctx);
    const board = boards.find((one) => idText(one) === String(data.board));
    if (!board) throw new AlterError("FORBIDDEN", 403, "이 보드에 글을 쓸 권한이 없어졌거나 보드를 찾지 못했습니다.");
    if (data.action === "create") {
      const body = await callController(api.create, {
        user: ctx.user,
        body: { board: idText(board), title: data.title, content: data.content, isDraft: !data.publish },
        label: "보드 글쓰기",
        forbidden,
      });
      const id = idText(body.post);
      return {
        summary: data.publish
          ? `「${boardLabel(board)}」 보드에 ${quoteWith(data.title, "을/를")} 공개 글로 올렸습니다. 보드 구성원이 볼 수 있습니다.`
          : `「${boardLabel(board)}」 보드에 ${quoteWith(data.title, "을/를")} 비공개 초안으로 올렸습니다. 읽어 보고 공개하면 구성원에게 보입니다.`,
        readBack: savedPostText(body.post?.title ?? data.title, body.post?.content ?? data.content),
        links: id ? [{ kind: "page", title: `「${String(data.title).slice(0, 30)}」 열기`, path: postPath(idText(board), id) }] : [],
        refresh: "boards",
      };
    }
    const posts = await loadMyPosts(ctx, board);
    const post = posts.find((one) => idText(one) === String(data.post));
    if (!post) throw new AlterError("FORBIDDEN", 403, "고칠 글을 찾지 못했습니다. 지워졌거나 내 글이 아닙니다.");
    if (pin && stamp(post) !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 글이 바뀌었습니다. 다시 요청해 주세요.");
    const open = (where, title = post.title) => [
      { kind: "page", title: `「${String(title).slice(0, 30)}」 열기`, path: postPath(idText(where), idText(post)) },
    ];
    if (data.action === "publish" || data.action === "unpublish") {
      const toDraft = data.action === "unpublish";
      await callController(api.update, {
        user: ctx.user,
        params: { _id: idText(post) },
        body: { isDraft: toDraft },
        label: toDraft ? "보드 글 비공개로" : "보드 글 공개",
        forbidden: "이 글의 공개 상태를 바꿀 권한이 없습니다.",
      });
      return {
        summary: toDraft ? `「${post.title}」 글을 비공개로 바꿨습니다.` : `「${post.title}」 글을 공개했습니다.`,
        links: open(board),
        refresh: "boards",
      };
    }
    if (data.action === "move") {
      const to = boards.find((one) => idText(one) === String(data.to));
      if (!to) throw new AlterError("FORBIDDEN", 403, "옮길 보드에 글을 쓸 권한이 없어졌거나 보드를 찾지 못했습니다.");
      const done = await movePost(ctx, { post, from: board, to });
      if (!done) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 글이 옮겨졌거나 지워졌습니다. 다시 요청해 주세요.");
      return {
        summary: `「${post.title}」 글을 「${boardLabel(to)}」 보드로 옮겼습니다.`,
        links: open(to),
        refresh: "boards",
      };
    }
    const content = data.content !== undefined || data.append ? nextContent(post, data) : undefined;
    await callController(api.update, {
      user: ctx.user,
      params: { _id: idText(post) },
      body: { ...(data.title ? { title: data.title } : {}), ...(content !== undefined ? { content } : {}) },
      label: "보드 글 고치기",
      forbidden: "이 글을 고칠 권한이 없습니다.",
    });
    const title = data.title || post.title;
    // 고친 뒤 저장된 글을 다시 읽는다. 요청이 수정된 본문을 보여 달라고 했으면 결과에 싣는다(#787).
    const saved = (await loadMyPosts(ctx, board)).find((one) => idText(one) === idText(post));
    return {
      summary: `「${title}」 글을 고쳤습니다.`,
      readBack: savedPostText(saved?.title ?? title, saved?.content ?? content ?? post.content),
      links: [{ kind: "page", title: `「${String(title).slice(0, 30)}」 열기`, path: postPath(idText(board), idText(post)) }],
      refresh: "boards",
    };
  },
});

export default writePost;
