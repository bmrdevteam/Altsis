/**
 * 보드에 글(문서) 쓰기와 내 글 고치기. 확인 카드를 누른 뒤에만 저장한다. 저장은 화면과 같은 posts.create·update를 같은
 * 사용자로 불러 작성 권한(isBoardWriter)·열람 범위 검증이 화면과 같다. 새 글은 비공개 초안, 이번 요청에서 공개로 올리라고 한
 * 때만 공개(#787). "만들고 공개로 바꿔 줘"의 공개는 이어 하기의 새 카드(#866). 고치기는 내 글(학교 관리자는 공개 글도, #1311)의
 * 제목·본문만. 공개·비공개(publish·unpublish, #773)와 옮기기(move)는 내 글만, 공개는 보드 알림 설정대로 새 글 알림이 간다. */

import { boardOnCard } from "../../core/openCard.js";
import { postPath } from "../lib/screenPaths.js";
import { z } from "zod";
import { isBoardWriter } from "../../../services/boards.js";
import { postBoardSchool } from "../../../services/postEditAccess.js";
import { sourceRefusal } from "../../../services/postSource.js";
import { isSchoolManager } from "../../../utils/schoolManager.js";
import { AlterError } from "../../core/errors.js";
import { particle, quoteWith } from "../../core/particle.js";
import { wordsAbout } from "../../core/quotedName.js";
import { defineTool } from "../defineTool.js";
import { asksToPublishNew, draftInsteadNote, withFollowUp } from "../lib/publishAsk.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { boardLabel, loadManageableBoards, missingBoardAsk, moveChoices, pickBoard } from "../lib/boardTargets.js";
import { callController } from "../lib/controllerCall.js";
import { choosePost, isMyPost, loadEditablePosts, movable, otherWriterNote, pointsAtOpenPost, twinTail, writerOnlyError } from "../lib/postPick.js";
import { verifySavedPost } from "../lib/savedRead.js";
import { retitleFor } from "../lib/postAsk.js";
import { bodyChange, chars, firstLine, keepsMostLines, lengthNote, nextContent, postCard, postTarget, savedPostText, withLineBreaks } from "../lib/postText.js";
import { openTitle, say, sayAs, sayDone, sayJoin } from "../../core/say.js";
import { wallParts } from "../lib/wallTime.js";

const TITLE_MAX = 120;
const CONTENT_MAX = 20000;
/** 고치려고 보여 주는 본문 길이. 넘으면 앞만 보이고 덧붙이기(append)를 쓰게 한다. */
const READ_MAX = 6000;

const input = z
  .object({
    action: z
      .enum(["create", "edit", "publish", "unpublish", "move"])
      .describe("create 새 글(공개하라면 공개 글, 아니면 비공개 초안), edit 내 글 고치기, publish 공개, unpublish 비공개로, move 다른 보드로 옮기기"),
    board: z.string().trim().max(80).optional().describe("보드 이름. 비우면 지금 연 보드"),
    post: z.string().trim().max(TITLE_MAX).optional().describe("create 말고: 글의 id 또는 제목(일부). 비우면 지금 연 글"),
    to: z.string().trim().max(80).optional().describe("move: 옮길 보드 이름(비우면 옮길 수 있는 보드만 보여 줌)"),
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
const stamp = (post) => {
  const time = post?.updatedAt ? new Date(post.updatedAt).getTime() : 0;
  return `${idText(post)}:${Number.isFinite(time) ? time : 0}`;
};

/** 글을 쓸 수 있는 보드. 고치기(edit)는 학교 관리자가 남의 공개 글을 고칠 수 있는 보드도(글 수정 API와 같음, #1311). */
const loadBoards = (ctx, { edit = false } = {}) =>
  (ctx.deps?.loadWritableBoards ||
    ((one) =>
      loadManageableBoards(one, {
        check: (board, user) => isBoardWriter(board, user, "teacher") || (edit && isSchoolManager(user, postBoardSchool(board))),
      })))(ctx);

const chooseBoard = async (ctx, name, opts) => {
  const boards = await loadBoards(ctx, opts);
  if (!boards.length) return { error: "글을 쓸 수 있는 보드가 없습니다. 보드 관리자에게 글쓴이 권한을 받아야 합니다." };
  const onCard = boardOnCard(ctx, "write_post", name);
  const picked = pickBoard(boards, onCard.name, ctx.pageContext?.boardId, { message: ctx.userMessage ?? ctx.message ?? "", heard: onCard.heard });
  if (picked.board || picked.said) return picked.board ? { board: picked.board } : missingBoardAsk(ctx, { phrase: picked.said, candidates: picked.candidates, what: "쓸" });
  const names = (picked.candidates || []).map((board) => `「${boardLabel(board)}」`).join(", ");
  if (picked.missed) return { error: `${quoteWith(String(name).slice(0, 40), "이/가")} 들어간, 글을 쓸 수 있는 보드가 없습니다. 쓸 수 있는 보드: ${names}.` };
  return { error: `어느 보드에 쓸지 사용자에게 물으세요: ${names}.` };
};

// 같은 제목 내 글 찾기(#720)는 내 글만 본다.
const loadMyPosts = async (ctx, board) => (await loadEditablePosts(ctx, board)).filter((post) => isMyPost(ctx, post));

const monthDay = (value, at) => {
  const time = value ? new Date(value) : null;
  if (!time || Number.isNaN(time.getTime())) return "";
  const day = wallParts(time, at).date;
  return `${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일`;
};

/** 같은 보드에 같은 제목의 내 글이 있으면 카드에 밝힌다(#720: 같은 글이 하나 더 생김). 새로 쓸지 고칠지는 사용자가 정한다. */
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
  const when = monthDay(twin.updatedAt, ctx);
  const open = idText(twin) === String(ctx.pageContext?.postId || "") ? " 지금 연 글입니다." : "";
  return {
    card: ` 이 보드에 같은 제목으로 쓴 내 글이 이미 있습니다(${state}, ${when ? `마지막 수정 ${when}, ` : ""}${body}).${open} 누르면 같은 제목의 글이 하나 더 생깁니다.`,
    followUp: `같은 제목의 글이 이미 있다는 것을 답에 알리고, 새 글 대신 그 글을 고치길 원하면 write_post edit(post: 「${twin.title}」)로 바꿀 수 있다고 물으세요.`,
  };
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

export { asksToPublishNew, draftInsteadNote };

/** 공개·비공개 바꾸기와 옮기기의 카드. 모두 내 글만(plan이 writerOnlyError로 거른다). */
const planStateChange = async (ctx, data, { board, post, label, guessed }) => {
  const title = `「${post.title}」${twinTail(post)}`;
  const guess = guessed ? " 제목을 말하지 않아 가장 최근에 고친 내 글을 골랐습니다." : "";
  // 제목도 바꾸라고 했으면 같은 저장이라 한 카드에 담는다(#1377, lib/postAsk.js).
  const retitle = data.action === "move" ? "" : retitleFor(data, post, ctx.userMessage ?? ctx.message, boardLabel(board));
  const renamed = retitle ? sayAs(` 제목도 ${title} → 「${retitle}」${particle(retitle, "으로/로")} 바꿉니다.`, "say.note.postRetitleAlso", { before: post.title, after: retitle }).text : "";
  // 요약의 틀 문장: 글은 그대로, 종류와 값은 옆에(core/say.js). 같은 제목 덧말(twinTail)이 붙으면 종류를 붙이지 않아 원문을 펼쳐 보인다.
  const head = (text, key, more = {}) => (twinTail(post) ? text : sayAs(text, `say.summary.${key}`, { board: boardLabel(board), title: post.title, ...more }).text);
  const input = { ...data, ...(retitle ? { title: retitle } : {}), board: idText(board), post: idText(post) };
  const same = (state) => ({ read: true, same: true, summary: `${quoteWith(post.title, "은/는")} 이미 ${state}입니다. 카드를 만들지 않았습니다.` });
  if (data.action === "publish") {
    if (!post.isDraft && !retitle) return same("공개된 글");
    const alertWords = post.isDraft ? await alertWordsFor(ctx, board) : "";
    return {
      summary: post.isDraft ? sayJoin([head(`${label}의 비공개 초안 ${title}${particle(post.title, "을/를")} 공개합니다.`, "postPublish"), renamed, sayAs(` 공개하면 ${audience(post)}${particle(audience(post), "이/가")} 볼 수 있습니다.`, post.permissionRead?.users?.length ? "say.note.postAudienceNamed" : "say.note.postAudienceAll", { n: post.permissionRead?.users?.length || 0 }).text, alertWords, guess]) : sayJoin([head(`${label}의 ${title}${particle(post.title, "은/는")} 이미 공개된 글이라 공개 상태는 그대로 둡니다.`, "postAlreadyPublic"), renamed, guess]),
      input,
      pin: stamp(post),
    };
  }
  if (data.action === "unpublish") {
    if (post.isDraft && !retitle) return same("비공개 초안");
    return {
      summary: post.isDraft ? sayJoin([head(`${label}의 ${title}${particle(post.title, "은/는")} 이미 비공개 초안이라 그대로 둡니다.`, "postAlreadyDraft"), renamed, guess]) : sayJoin([head(`${label}의 공개된 글 ${title}${particle(post.title, "을/를")} 비공개로 바꿉니다.`, "postUnpublish"), renamed, " 나만 보게 되고, 읽음 기록이 지워져 다시 공개하면 모두에게 안 읽은 글로 보입니다. 댓글은 남습니다.", guess]),
      input,
      pin: stamp(post),
    };
  }
  const target = await chooseBoard(ctx, data.to);
  if (target.error) return { error: target.ask ? target.error : target.error.replace("어느 보드에 쓸지", "어느 보드로 옮길지"), ask: target.ask };
  const to = target.board;
  if (idText(to) === idText(board)) return moveChoices(await loadBoards(ctx), board, post); // 지금 보드는 후보가 아니다(#1261)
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
    summary: sayJoin([head(`${label}의 ${state} ${title}${particle(post.title, "을/를")} 「${boardLabel(to)}」 보드로 옮깁니다.`, post.isDraft ? "postMoveDraft" : "postMovePublic", { to: boardLabel(to) }), " 댓글·조회수는 함께 옮겨지고 원래 보드에서는 사라집니다.", extra.length ? ` ${extra.join(", ")}.` : "", guess]),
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

/** 보드를 말하지 않은 고치기·공개 바꾸기는 내 글이 있는 보드에서 찾는다(#773). 글 id는 보드 이름보다 앞선다(#1176). */
const boardOfMyPost = async (ctx, query, opts) => {
  const [text, byId] = [squash(query), /^[a-f0-9]{24}$/i.test(query)];
  if (!text) return undefined;
  const boards = (await loadBoards(ctx, opts)).filter((one) => !String(one._id).startsWith("course:")).slice(0, 20);
  const found = [];
  for (const one of boards) {
    const posts = await loadMyPosts(ctx, one);
    if (posts.some((post) => (byId ? idText(post) === query : squash(post.title).includes(text)))) found.push(one);
  }
  return found.length === 1 ? found[0] : undefined;
};

const plan = async (ctx, asked) => {
  const data = withLineBreaks(asked); // 사용자가 나눈 줄은 저장 뒤에도 나뉘게(#1378)
  // "이 글"이면 연 글의 보드(모델이 앞 대화의 보드 이름을 넣어도).
  const openPost = data.action !== "create" && ctx.pageContext?.postId && ctx.pageContext?.boardId && pointsAtOpenPost(ctx.userMessage ?? ctx.message);
  const edit = { edit: data.action === "edit" };
  let chosen = await chooseBoard(ctx, openPost ? undefined : data.board, edit);
  if (data.action !== "create" && data.post && ((chosen.error && !data.board) || /^[a-f0-9]{24}$/i.test(data.post))) {
    const home = await boardOfMyPost(ctx, data.post, edit);
    if (home) chosen = { board: home };
  }
  if (chosen.error) return { error: chosen.error, ask: chosen.ask };
  const { board } = chosen;
  const label = `「${boardLabel(board)}」 보드`;
  if (String(board._id).startsWith("course:")) return { error: "그 수업은 아직 수업 보드가 없습니다. 수업 화면에서 보드를 먼저 만들어야 합니다." };
  if (data.action === "create") {
    if (!data.title) return { error: "글 제목(title)이 필요합니다." };
    if (!String(data.content || "").trim()) return { error: "본문(content)이 필요합니다. 글 전체를 마크다운으로 넣으세요." };
    const lead = firstLine(data.content);
    const twin = await sameTitlePost(ctx, board, data);
    const shape = `${lengthNote(data.content)}${lead ? `, 첫 줄 "${lead}"` : ""}`;
    // 공개는 사용자 말이 정한다(모델이 publish를 넣어도 말에 없으면 초안, 빠뜨려도 말에 있으면 공개, #1757). 글마다 그 제목이 든 문장을 본다(#1474).
    const publish = asksToPublishNew(wordsAbout(ctx?.taskRequest || ctx?.userMessage, data.title, "공개"), ctx);
    const { publish: _asked, ...rest } = data;
    if (publish) {
      const alertWords = await alertWordsFor(ctx, board);
      return {
        summary: `${label}에 ${quoteWith(data.title, "을/를")} 공개 글로 올립니다(${shape}). 올리면 보드 구성원 전체가 볼 수 있습니다.${alertWords}${twin.card}`,
        ...(twin.followUp ? { followUp: twin.followUp } : {}), card: postCard(boardLabel(board), data, true),
        input: { ...rest, publish: true, board: idText(board) },
      };
    }
    return {
      summary: `${label}에 ${quoteWith(data.title, "을/를")} 비공개 초안으로 올립니다(${shape}). 공개하기 전에는 나만 보고 알림도 가지 않습니다.${twin.card}`,
      // 초안이 된 까닭은 카드가 아니라 모델에게만(followUp) 준다.
      ...withFollowUp(twin.followUp, draftInsteadNote(_asked, publish, ctx?.taskRequest || ctx?.userMessage)), card: postCard(boardLabel(board), data, false),
      input: { ...rest, board: idText(board) },
    };
  }
  const found = await choosePost(ctx, board, data.post, { action: data.action });
  if (data.action === "move" && (!data.to || found.error)) return moveChoices(await loadBoards(ctx), board, ...movable(ctx, found)); // 오류 대신 후보(#1261 25R)
  if (found.error) return { error: found.error };
  const { post } = found;
  if (data.action === "publish" || data.action === "unpublish" || data.action === "move") {
    if (writerOnlyError(ctx, post)) return { error: writerOnlyError(ctx, post) };
    return planStateChange(ctx, data, { board, post, label, guessed: found.guessed });
  }
  // 본문 고치기는 이번 턴에 지금 본문을 먼저 보여 준다(모르면 고치기를 덧붙이기로 바꿈, 2026-12-12). 본 뒤 content·append를 고르고, writeTurn 없는 호출은 그대로.
  if (ctx.writeTurn && !ctx.writeTurn.seenPosts) ctx.writeTurn.seenPosts = new Set();
  const seen = ctx.writeTurn ? ctx.writeTurn.seenPosts : null;
  const touchesBody = data.content !== undefined || Boolean(data.append);
  if (touchesBody && sourceRefusal(post)) return { error: sourceRefusal(post) };
  if ((!data.title && !touchesBody) || (touchesBody && seen && !seen.has(stamp(post)) && !keepsMostLines(post.content, data.content))) { // 부분 고치기는 본 것으로(#2151)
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
  if (!bits.length) return { read: true, same: true, summary: "지금 글과 같아 바꿀 것이 없습니다. 카드를 만들지 않았습니다." };
  const state = post.isDraft ? "비공개 초안" : "공개된 글";
  const guess = found.guessed ? " 제목을 말하지 않아 가장 최근에 고친 내 글을 골랐습니다." : "";
  return {
    summary: sayJoin([twinTail(post) ? `${label}의 ${state} 「${post.title}」${twinTail(post)}${particle(post.title, "을/를")} 고칩니다:` : sayAs(`${label}의 ${state} 「${post.title}」${particle(post.title, "을/를")} 고칩니다:`, post.isDraft ? "say.summary.postEditDraft" : "say.summary.postEditPublic", { board: boardLabel(board), title: post.title }).text, ` ${bits.join(", ")}.`, " 공개 상태는 그대로입니다.", otherWriterNote(ctx, post), guess]), // 바뀌는 곳(bits)은 사용자 글이 섞여 원문으로 펼쳐 본다
    input: { ...data, board: idText(board), post: idText(post) },
    pin: stamp(post),
  };
};

const controllers = async (ctx) => ctx.deps?.postControllers || (await import("../../../controllers/posts.js"));

const writePost = defineTool({
  name: "write_post", mcp: "confirm", mcpFixed: { action: "create", publish: false } /* MCP는 비공개 새 글 제안만(확인은 Altsis에서) */,
  label: "보드 글쓰기",
  activity: "보드에 글 올리는 중",
  description:
    "보드에 글(안내문·자료)을 올리거나(공개하라면 공개 글, 아니면 비공개 초안), 글 제목·본문 고치기(내 글, 학교 관리자는 남의 공개 글도)·내 글 공개·비공개로 바꾸기·다른 보드로 옮기기를 합니다.",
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
    "보드에 글 올리기·내 글 고치기·공개·비공개·옮기기: write_post(새 글은 공개하라면 publish: true로 공개 글, 아니면 비공개 초안). 내 글 일부를 바꿔 쓰려면 edit를 바꿀 것 없이 불러 본문을 먼저 보세요.",
  ],
  include: (deps = {}) => wantsBoardWork(deps, "board"),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.read) return { read: true, summary: result.summary, ...(result.same ? { same: true } : {}), ...(result.mustSay ? { mustSay: result.mustSay } : {}) };
    if (result.error) return { error: "INVALID_INPUT", summary: result.error, ...(result.ask ? { ask: result.ask } : {}) };
    return {
      summary: result.summary,
      input: result.input,
      // 같은 대상이면 같은 카드에서 앞 항목을 바꾼다(#788: 같은 제목 새 글 초안이 카드에 두 번 담겨 두 번 저장됨).
      target: postTarget(result.input),
      ...(result.pin ? { pin: result.pin } : {}),
      ...(result.followUp ? { followUp: result.followUp } : {}), ...(result.card ? { card: result.card } : {}),
    };
  },
  async commit(ctx, data, { pin } = {}) {
    const api = await controllers(ctx);
    const forbidden = "이 보드에 글을 쓸 권한이 없습니다. 보드 관리자에게 글쓴이 권한을 받아야 합니다.";
    const boards = await loadBoards(ctx, { edit: data.action === "edit" });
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
        summary: sayAs(
          data.publish
            ? `「${boardLabel(board)}」 보드에 ${quoteWith(data.title, "을/를")} 공개 글로 올렸습니다. 보드 구성원이 볼 수 있습니다.`
            : `「${boardLabel(board)}」 보드에 ${quoteWith(data.title, "을/를")} 비공개 초안으로 올렸습니다. 읽어 보고 공개하면 구성원에게 보입니다.`,
          data.publish ? "say.result.postPublished" : "say.result.postDrafted",
          { board: boardLabel(board), title: data.title }
        ).text,
        readBack: savedPostText(body.post?.title ?? data.title, body.post?.content ?? data.content),
        links: id ? [{ kind: "page", title: openTitle(data.title), path: postPath(idText(board), id) }] : [],
        refresh: "boards",
        // 남은 단계(#866)는 이 id로 잇는다. expect는 다시 읽기(#879)가 견줄 값.
        ...(id ? { saved: { kind: "post", id } } : {}), expect: { title: data.title, isDraft: !data.publish },
      };
    }
    const posts = data.action === "edit" ? await loadEditablePosts(ctx, board) : await loadMyPosts(ctx, board);
    const post = posts.find((one) => idText(one) === String(data.post));
    if (!post) throw new AlterError("FORBIDDEN", 403, "고칠 글을 찾지 못했습니다. 지워졌거나 고칠 수 없는 글입니다.");
    if (pin && stamp(post) !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 글이 바뀌었습니다. 다시 요청해 주세요.");
    const open = (where, title = post.title) => [
      { kind: "page", title: openTitle(title), path: postPath(idText(where), idText(post)) },
    ];
    if (data.action === "publish" || data.action === "unpublish") {
      const toDraft = data.action === "unpublish";
      const title = data.title && data.title !== post.title ? data.title : ""; // 제목도 같이(#1377)
      await callController(api.update, {
        user: ctx.user,
        params: { _id: idText(post) },
        body: { isDraft: toDraft, ...(title ? { title } : {}) },
        label: toDraft ? "보드 글 비공개로" : "보드 글 공개",
        forbidden: "이 글의 공개 상태를 바꿀 권한이 없습니다.",
      });
      return {
        summary: sayDone(`「${post.title}」 글을 ${toDraft ? "비공개로 바꿨" : "공개했"}습니다.${title ? ` 제목은 「${title}」${particle(title, "으로/로")} 바꿨습니다.` : ""}`, toDraft ? "say.done.postMadeDraft" : "say.done.postMadePublic", { title: post.title }, Boolean(title)),
        links: open(board, title || post.title),
        refresh: "boards",
        saved: { kind: "post", id: idText(post) }, expect: { isDraft: toDraft, ...(title ? { title } : {}) },
      };
    }
    if (data.action === "move") {
      const to = boards.find((one) => idText(one) === String(data.to));
      if (!to) throw new AlterError("FORBIDDEN", 403, "옮길 보드에 글을 쓸 권한이 없어졌거나 보드를 찾지 못했습니다.");
      const done = await movePost(ctx, { post, from: board, to });
      if (!done) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 글이 옮겨졌거나 지워졌습니다. 다시 요청해 주세요.");
      return {
        summary: say("say.result.postMoved", { title: post.title, board: boardLabel(to) }).text,
        links: open(to),
        refresh: "boards",
        saved: { kind: "post", id: idText(post) }, expect: { board: idText(to) },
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
    const saved = (await loadEditablePosts(ctx, board)).find((one) => idText(one) === idText(post));
    return {
      summary: say("say.result.postEdited", { title }).text,
      readBack: savedPostText(saved?.title ?? title, saved?.content ?? content ?? post.content),
      links: [{ kind: "page", title: openTitle(title), path: postPath(idText(board), idText(post)) }],
      refresh: "boards",
      saved: { kind: "post", id: idText(post) }, expect: { title },
    };
  },
  verify: (ctx, data, done) => verifySavedPost(ctx.academyId, done), // 저장 뒤 다시 읽기(#879)
});

export default writePost;
