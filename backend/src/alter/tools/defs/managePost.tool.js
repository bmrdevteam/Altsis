/**
 * 보드 글 하나를 지우거나(delete) 목록 맨 위에 고정·해제한다(pin·unpin). 확인 카드를 누른 뒤에만 한다.
 *
 * 전에는 글 삭제·고정 도구가 없어 비공개 글 삭제를 "공개된 글만 지울 수 있다"며 거절하거나(#827),
 * 화면에 없는 「고정」 메뉴를 안내했다(#831). 저장은 화면과 같은 posts.remove·pin을 같은 사용자로 부른다.
 * 라우트 미들웨어가 하던 고정 권한(보드 학교 관리자)과 삭제 권한(작성자 또는 관리자)은 policy/postManageAccess.js로
 * 카드 전과 저장 전에 다시 본다. 화면은 공개 중인 글을 바로 지우지 않으므로(먼저 비공개), 공개 글이면 카드가 그 두 단계를 말한다.
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { particle, quoteWith } from "../../core/particle.js";
import { twinTail } from "../lib/postTwins.js";
import { canDeletePost, canPinPost } from "../../policy/postManageAccess.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { boardLabel } from "../lib/boardTargets.js";
import { chooseReadablePost, idText, postPath } from "../lib/boardPosts.js";
import { callController } from "../lib/controllerCall.js";
import { isLive, readPost } from "../lib/savedRead.js";
import { commitActivityPin, isActivityPin, proposeActivityPin } from "../lib/activityPinPost.js";
import { openTitle, say, sayAs, sayParts, sayJoin } from "../../core/say.js";

const input = z
  .object({
    action: z.enum(["delete", "pin", "unpin"]).describe("delete 글 하나 지우기, pin 보드 목록 맨 위에 고정, unpin 고정 풀기"),
    post: z.string().trim().max(120).optional().describe("글 제목(일부) 또는 id. 비우면 지금 연 글"),
    board: z.string().trim().max(80).optional().describe("보드 이름. 비우면 지금 연 보드"),
  })
  .strict();

const stamp = (post) => `${idText(post)}:${post.isDraft ? "d" : "p"}:${post.isPinned ? 1 : 0}`;

const plan = async (ctx, data) => {
  const picked = await chooseReadablePost(ctx, data, { what: "어느 글인지" });
  if (picked.error) return { error: picked.error, ask: picked.ask, missing: true };
  const { post, entry } = picked.hit;
  const where = `「${boardLabel(entry.board)}」 보드의 「${post.title}」${twinTail(post)}${particle(post.title, "을/를")}`;
  // 요약의 틀 문장: 글은 그대로, 종류와 값은 옆에. 같은 제목이 여럿이라 덧말(twinTail)이 붙으면 틀 문장만 싣고 덧말은 원문으로 펼쳐 본다(more).
  const head = (text, key) => (twinTail(post) ? sayParts(text, [[key, { board: boardLabel(entry.board), title: post.title }], null]) : sayAs(text, key, { board: boardLabel(entry.board), title: post.title }).text);
  if (data.action === "delete") {
    if (!canDeletePost(ctx.user, post, entry.board)) return { error: "글을 쓴 사람과 학교 관리자만 글을 지울 수 있습니다. 이 글은 지울 수 없습니다." };
    const steps = say(post.isDraft ? "say.note.postDeleteDraft" : "say.note.postDeletePublic").text;
    return { post, entry, summary: sayJoin([head(`${where} 지웁니다.`, "say.summary.postDelete"), steps, say("say.note.postOthersKept").text], " ") };
  }
  if (!canPinPost(ctx.user, entry.board)) return { error: "글 고정은 그 학교 관리자만 할 수 있습니다. 이 계정은 고정할 수 없습니다." };
  const pin = data.action === "pin";
  if (Boolean(post.isPinned) === pin) return { same: true, summary: `${quoteWith(post.title, "은/는")} 이미 ${pin ? "고정된" : "고정되지 않은"} 글입니다. 카드를 만들지 않았습니다.` };
  return {
    post,
    entry,
    summary: pin ? head(`${where} 보드 글 목록 맨 위에 고정합니다.`, "say.summary.postPin") : head(`${where} 고정에서 풉니다(목록 맨 위에서 내려감).`, "say.summary.postUnpin"),
  };
};

const postsApi = async (ctx) => ctx.deps?.postControllers || (await import("../../../controllers/posts.js"));

export default defineTool({
  name: "manage_post", mcp: "off",
  label: "보드 글 관리",
  activity: "보드 글 다루는 중",
  description: "볼 수 있는 보드 글 하나를 지우거나(delete) 보드 목록 맨 위에 고정·해제합니다(pin·unpin, 학교 관리자). 활동 이름이면 내 활동 목록에 고정·해제. 확인 카드를 누르면 실행됩니다.",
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
  promptHints: ["보드 글 삭제·고정·고정 해제: manage_post."],
  include: (deps = {}) => wantsBoardWork(deps, "board"),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    // 글을 못 찾은 고정·해제는 같은 이름의 활동 고정일 수 있다(#1970, 화면의 「상단에 고정」은 둘 다에 있다).
    const activity = result.missing && !result.ask ? await proposeActivityPin(ctx, data) : null;
    if (activity) return activity;
    if (result.error) return { error: "INVALID_INPUT", summary: result.error, ...(result.ask ? { ask: result.ask } : {}) };
    if (result.same) return { read: true, summary: result.summary };
    return {
      summary: result.summary,
      input: { ...data, post: idText(result.post), board: idText(result.entry.board) },
      pin: stamp(result.post),
    };
  },
  async commit(ctx, data, { pin } = {}) {
    if (isActivityPin(pin)) return commitActivityPin(ctx, data, pin);
    const picked = await chooseReadablePost(ctx, { post: data.post, board: data.board });
    if (picked.error) throw new AlterError("FORBIDDEN", 403, picked.error);
    const { post, entry } = picked.hit;
    if (pin && stamp(post) !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 글이 바뀌었습니다. 다시 요청해 주세요.");
    const api = await postsApi(ctx);
    const call = (fn, body, label, forbidden) => callController(fn, { user: ctx.user, params: { _id: idText(post) }, body, label, forbidden });
    if (data.action === "delete") {
      if (!canDeletePost(ctx.user, post, entry.board)) throw new AlterError("FORBIDDEN", 403, "이 글을 지울 권한이 없어졌습니다.");
      if (!post.isDraft) await call(api.update, { isDraft: true }, "글 비공개로 바꾸기", "글을 쓴 사람과 학교 관리자만 바꿀 수 있습니다.");
      await call(api.remove, {}, "글 지우기", "글을 쓴 사람과 학교 관리자만 글을 지울 수 있습니다.");
      return { summary: sayAs(`${quoteWith(post.title, "을/를")} 지웠습니다.`, "say.result.postDeleted", { title: post.title }).text, refresh: "boards", expect: { id: idText(post), gone: true } };
    }
    if (!canPinPost(ctx.user, entry.board)) throw new AlterError("FORBIDDEN", 403, "글 고정은 그 학교 관리자만 할 수 있습니다.");
    const pinOn = data.action === "pin";
    await call(api.pin, { isPinned: pinOn }, pinOn ? "글 고정" : "글 고정 풀기", "글 고정은 그 학교 관리자만 할 수 있습니다.");
    return {
      summary: pinOn
        ? sayAs(`${quoteWith(post.title, "을/를")} 보드 목록 맨 위에 고정했습니다.`, "say.result.postPinned", { title: post.title }).text
        : sayAs(`${quoteWith(post.title, "을/를")} 고정에서 풀었습니다.`, "say.result.postUnpinned", { title: post.title }).text,
      links: [{ kind: "page", title: openTitle(post.title), path: postPath(idText(entry.board), idText(post)) }],
      refresh: "boards",
      expect: { id: idText(post), isPinned: pinOn },
    };
  },
  // 저장 뒤 다시 읽기(#879): 지운 글은 더 보이지 않고, 고정한 글은 고정 상태가 바뀐 대로인지.
  async verify(ctx, data, done) {
    const expect = done?.expect;
    if (!expect?.id) return null;
    const post = await readPost(ctx.academyId, expect.id);
    if (expect.gone) return isLive(post) ? { ok: false, note: "지운 글이 아직 보드에 있습니다." } : { ok: true };
    if (!isLive(post)) return { ok: false, note: "글을 보드에서 찾지 못했습니다." };
    return Boolean(post.isPinned) === expect.isPinned ? { ok: true } : { ok: false, note: "글 고정 상태가 요청과 다릅니다." };
  },
});
