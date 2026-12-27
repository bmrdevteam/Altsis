/**
 * 글 첨부 파일의 내려받기 링크(서명 URL)를 누구에게 발급할지 한 곳에서 정한다.
 * 파일 키만으로 발급하지 않는다. 그 키를 첨부로 가진 글을 찾아, 그 글을 화면에서 읽을 수 있는 사람
 * (보드 접근 + 글 열람 권한, services/livePostBoard.js readablePostIds)에게만 발급한다.
 * 설문 파일(services/surveyFileAccess.js)과 같은 방식이다.
 */
import { Post } from "../models/index.js";
import { isAcademyFileKey } from "../utils/academyFileKey.js";
import { readablePostIds } from "./livePostBoard.js";
import { canUseSurveyFile } from "./surveyFileAccess.js";

/** 같은 키를 가진 글(복제한 글 등)을 이만큼까지 본다. */
const MAX_POSTS_PER_KEY = 20;

/** 이 학원의 글 첨부(`{academyId}/posts/...`, _s3/postMulter.js)인지. 글에 적힌 키는 화면이 보낸 값이라 따로 본다. */
export const isPostFileKey = (academyId, key) => isAcademyFileKey(academyId, "posts", key);

/**
 * 이 사용자에게 이 글 첨부 파일 키의 링크를 발급해도 되는지.
 * 이 학원의 글 첨부가 아니거나, 키를 첨부로 가진 살아 있는 글이 없으면(저장 전이거나 없는 키) 발급하지 않는다.
 * @param {object} user - req.user
 * @param {unknown} key
 * @returns {Promise<boolean>}
 */
export const canSignPostFile = async (user, key) => {
  if (!isPostFileKey(user?.academyId, key)) return false;
  const posts = await Post(user.academyId)
    .find({ isActive: true, "attachments.key": key })
    .select("_id")
    .limit(MAX_POSTS_PER_KEY)
    .lean();
  if (!posts.length) return false;
  const readable = await readablePostIds(user.academyId, posts.map((post) => String(post._id)), user);
  return readable.size > 0;
};

/**
 * 이 키를 자기 글의 첨부로 새로 적어도 되는지: 이 학원의 글 첨부이고, 방금 올려 아직 어느 글에도 없거나 내가 쓴 글·읽을 수 있는 글의 것.
 * 글에 적힌 키가 곧 열람 근거라서(canSignPostFile), 남의 키를 자기 글에 적어 권한을 만들지 못하게 저장할 때 본다.
 */
const canUsePostFile = async (user, key) => {
  if (!isPostFileKey(user.academyId, key)) return false;
  const holder = await Post(user.academyId).findOne({ "attachments.key": key }).select("_id").lean();
  if (!holder) return true;
  if (await Post(user.academyId).exists({ "attachments.key": key, author: user._id })) return true;
  return canSignPostFile(user, key);
};

const attachmentKeys = (list) => (Array.isArray(list) ? list : []).map((file) => file?.key).filter(Boolean);
const surveyFileKeys = (surveys) =>
  (Array.isArray(surveys) ? surveys : []).flatMap((survey) => (survey?.questions || []).flatMap((question) => attachmentKeys(question?.attachments)));

/** sent 가운데 stored에 없던 키만 확인해, 쓸 수 없는 것이 하나라도 있는지. */
const addsUnusable = async (sent, stored, canUse) => {
  const kept = new Set(stored);
  for (const key of new Set(sent)) if (!kept.has(key) && !(await canUse(key))) return true;
  return false;
};

/**
 * 저장하려는 글에 쓸 수 없는 파일이 새로 들어온 칸의 이름(없으면 null).
 * 이미 그 글에 저장돼 있던 키는 그대로 두어도 된다(다른 칸을 고칠 수 있게. 여는 쪽이 다시 막는다).
 * @param {object} user - req.user
 * @param {{ attachments?: object[], surveys?: object[] }} body 요청 본문
 * @param {{ attachments?: object[], surveys?: object[] }} [post] 고치는 글
 * @returns {Promise<"attachments"|"surveys"|null>}
 */
export const unusableFileField = async (user, body, post = {}) => {
  if (await addsUnusable(attachmentKeys(body.attachments), attachmentKeys(post.attachments), (key) => canUsePostFile(user, key))) return "attachments";
  if (await addsUnusable(surveyFileKeys(body.surveys), surveyFileKeys(post.surveys), (key) => canUseSurveyFile(user, key))) return "surveys";
  return null;
};
