/**
 * 홈페이지로 만든 글을 학교 밖에 보이는 공유 링크.
 *
 * 켜고 끄기와 주소 이름: 그 글을 고칠 수 있는 교사·학교 관리자. 검색 노출: 학교 관리자. 대표: 아카데미 관리자. 열기: 주소를 아는 누구나.
 * 여는 순간마다 글의 지금 모습을 본다 — 글을 비공개로 돌리거나 지우거나, 보드를 지우거나, 홈페이지가 아니게 되거나, 학원이 꺼지면 열리지 않는다.
 */
import crypto from "crypto";
import { __NOT_FOUND, PERMISSION_DENIED } from "../messages/index.js";
import { sentence } from "../messages/sentences.js";
import { Post } from "../models/index.js";
import { PostPublicLink } from "../models/PostPublicLink.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { loadLivePostBoard, loadReadablePost } from "./livePostBoard.js";
import { canEditPost, postBoardSchool } from "./postEditAccess.js";
import { liveSourceOf } from "./postSource.js";
import { changeAddress, findByAddress, readAddressChange } from "./publicAddress.js";
import { isPublicAcademy, readPublicToken } from "./publicToken.js";

const tokenOf = (academyId, link) => (link ? `${academyId}.${link.secret}` : null);

/** 지금 밖에 보일 수 있는 홈페이지면 그 원본 */
const shownSite = (post) => {
  const source = post.isDraft ? null : liveSourceOf(post);
  return source?.mode === "site" ? source : null;
};

const loadSharablePost = async (academyId, postId, user) => {
  const { post, board, role, error } = await loadReadablePost(academyId, postId, user, { lean: true });
  if (error) return { error };
  const isStaff = role === "teacher" || isSchoolManager(user, postBoardSchool(board));
  if (!isStaff || !canEditPost(user, post, board)) return { error: { status: 403, message: PERMISSION_DENIED } };
  return { post, board };
};

/** 검색 노출은 그 학교의 관리자, 학원에 하나뿐인 대표는 아카데미 관리자가 정한다. */
const maySet = (user, board) => ({ searchable: isSchoolManager(user, postBoardSchool(board)), main: user.auth === "admin" });

/** 지금 대표인 다른 글의 제목. 대표를 바꿀 수 있는 사람에게만 알린다. */
const otherMainTitle = async (academyId, link, may) => {
  if (!link || link.main || !may.main) return null;
  const main = await findByAddress(PostPublicLink(academyId));
  if (!main) return null;
  const post = await Post(academyId).findById(main.post).select("title").lean();
  return post?.title || null;
};

/** 공유 창이 보는 링크의 모습. token이 null이면 꺼져 있다. */
const linkView = async (academyId, link, may) => ({
  token: tokenOf(academyId, link),
  academyId,
  name: link?.name || "",
  main: Boolean(link?.main),
  searchable: Boolean(link?.searchable),
  may,
  mainTitle: await otherMainTitle(academyId, link, may),
});

/** @returns {Promise<{ view?: object, error?: { status: number, message: string } }>} */
export const readPostLink = async (academyId, postId, user) => {
  const { post, board, error } = await loadSharablePost(academyId, postId, user);
  if (error) return { error };
  const link = await PostPublicLink(academyId).findOne({ post: post._id }).lean();
  return { view: await linkView(academyId, link, maySet(user, board)) };
};

/** 링크를 켠다. 이미 켜져 있으면 그 주소를 돌려준다. */
export const openPostLink = async (academyId, postId, user) => {
  const { post, board, error } = await loadSharablePost(academyId, postId, user);
  if (error) return { error };
  if (!shownSite(post)) return { error: { status: 409, ...sentence("shareOnlyPublicSite") } };
  const link = await PostPublicLink(academyId)
    .findOneAndUpdate(
      { post: post._id },
      { $setOnInsert: { secret: crypto.randomBytes(32).toString("hex"), createdBy: user._id } },
      { upsert: true, new: true }
    )
    .lean();
  return { view: await linkView(academyId, link, maySet(user, board)) };
};

/** 켜 둔 링크의 짧은 주소와 검색 노출을 고친다. */
export const changePostLink = async (academyId, postId, user, body) => {
  const { post, board, error } = await loadSharablePost(academyId, postId, user);
  if (error) return { error };
  const may = maySet(user, board);
  if (["searchable", "main"].some((key) => body?.[key] !== undefined && !may[key])) {
    return { error: { status: 403, message: PERMISSION_DENIED } };
  }
  const change = readAddressChange(body);
  if (change.error) return { error: change.error };
  const link = await PostPublicLink(academyId).findOne({ post: post._id }).lean();
  if (!link) return { error: { status: 404, message: __NOT_FOUND("link") } };
  const changed = await changeAddress(PostPublicLink(academyId), link._id, change);
  if (changed.error) return { error: changed.error };
  if (!changed.link) return { error: { status: 404, message: __NOT_FOUND("link") } };
  return { view: await linkView(academyId, changed.link, may) };
};

export const closePostLink = async (academyId, postId, user) => {
  const { post, board, error } = await loadSharablePost(academyId, postId, user);
  if (error) return { error };
  await PostPublicLink(academyId).deleteOne({ post: post._id });
  return { view: await linkView(academyId, null, maySet(user, board)) };
};

/** 링크가 가리키는 홈페이지의 원본 파일. 까닭을 가르지 않고 열 수 없으면 모두 404다. */
const openLink = async (academyId, link) => {
  const missing = { error: { status: 404, message: __NOT_FOUND("post") } };
  if (!link) return missing;
  const { post, error } = await loadLivePostBoard(academyId, link.post, { lean: true });
  const source = error ? null : shownSite(post);
  return source ? { source, searchable: Boolean(link.searchable) } : missing;
};

/** 긴 주소(비밀 글자)로 연다. */
export const resolvePostLink = async (token) => {
  const parts = await readPublicToken(token);
  return openLink(parts?.academyId, parts && (await PostPublicLink(parts.academyId).findOne({ secret: parts.secret }).lean()));
};

/** 짧은 주소로 연다. 이름이 없으면 대표 홈페이지 */
export const resolveAddress = async (academyId, name) =>
  openLink(academyId, (await isPublicAcademy(academyId)) ? await findByAddress(PostPublicLink(academyId), name) : null);
