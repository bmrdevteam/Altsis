/**
 * 홈페이지로 만든 글을 학교 밖에 보이는 공유 링크.
 *
 * 켜고 끄기: 그 글을 고칠 수 있는 교사·학교 관리자. 열기: 주소를 아는 누구나.
 * 여는 순간마다 글의 지금 모습을 본다 — 글을 비공개로 돌리거나 지우거나, 보드를 지우거나, 홈페이지가 아니게 되면 열리지 않는다.
 */
import crypto from "crypto";
import { hasAcademyConnection } from "../_database/mongodb/index.js";
import { __NOT_FOUND, PERMISSION_DENIED } from "../messages/index.js";
import { sentence } from "../messages/sentences.js";
import { PostPublicLink } from "../models/PostPublicLink.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { splitPublicToken } from "./altAppToken.js";
import { loadLivePostBoard, loadReadablePost } from "./livePostBoard.js";
import { canEditPost, postBoardSchool } from "./postEditAccess.js";
import { liveSourceOf } from "./postSource.js";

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
  return { post };
};

/** @returns {Promise<{ token?: string|null, error?: { status: number, message: string } }>} */
export const readPostLink = async (academyId, postId, user) => {
  const { post, error } = await loadSharablePost(academyId, postId, user);
  if (error) return { error };
  return { token: tokenOf(academyId, await PostPublicLink(academyId).findOne({ post: post._id }).lean()) };
};

/** 링크를 켠다. 이미 켜져 있으면 그 주소를 돌려준다. */
export const openPostLink = async (academyId, postId, user) => {
  const { post, error } = await loadSharablePost(academyId, postId, user);
  if (error) return { error };
  if (!shownSite(post)) return { error: { status: 409, ...sentence("shareOnlyPublicSite") } };
  const link = await PostPublicLink(academyId)
    .findOneAndUpdate(
      { post: post._id },
      { $setOnInsert: { secret: crypto.randomBytes(32).toString("hex"), createdBy: user._id } },
      { upsert: true, new: true }
    )
    .lean();
  return { token: tokenOf(academyId, link) };
};

export const closePostLink = async (academyId, postId, user) => {
  const { post, error } = await loadSharablePost(academyId, postId, user);
  if (error) return { error };
  await PostPublicLink(academyId).deleteOne({ post: post._id });
  return { token: null };
};

/** 링크로 여는 홈페이지의 원본 파일. 까닭을 가르지 않고 열 수 없으면 모두 404다. */
export const resolvePostLink = async (token) => {
  const missing = { error: { status: 404, message: __NOT_FOUND("post") } };
  const parts = splitPublicToken(token);
  if (!parts || parts.academyId === "root" || !hasAcademyConnection(parts.academyId)) return missing;
  const link = await PostPublicLink(parts.academyId).findOne({ secret: parts.secret }).lean();
  if (!link) return missing;
  const { post, error } = await loadLivePostBoard(parts.academyId, link.post, { lean: true });
  const source = error ? null : shownSite(post);
  return source ? { source } : missing;
};
