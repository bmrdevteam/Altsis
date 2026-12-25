/**
 * 글 첨부 파일의 내려받기 링크(서명 URL)를 누구에게 발급할지 한 곳에서 정한다.
 * 파일 키만으로 발급하지 않는다. 그 키를 첨부로 가진 글을 찾아, 그 글을 화면에서 읽을 수 있는 사람
 * (보드 접근 + 글 열람 권한, services/livePostBoard.js readablePostIds)에게만 발급한다.
 * 설문 파일(services/surveyFileAccess.js)과 같은 방식이다.
 */
import { Post } from "../models/index.js";
import { isAcademyFileKey } from "../utils/academyFileKey.js";
import { readablePostIds } from "./livePostBoard.js";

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
