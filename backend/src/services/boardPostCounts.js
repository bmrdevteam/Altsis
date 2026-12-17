/**
 * 보드 문서 탭의 글 수·안 읽은 글 수 한 곳(#1699).
 * 문서 탭 배지(controllers/posts.js unreadCount)와 Alter(read_board_posts)가 같이 쓴다.
 * 문서 탭 목록은 최근 20개만 불러와서, Alter가 화면 문맥의 「글 20개·안 읽음 17개」를 보드 전체 값으로 답했다
 * (배지는 보드 전체 기준이라 19였다).
 *  - 전체: 문서 탭 목록 규칙(지운 글 빼고, 비공개 초안은 내 것만, 열람 권한 canUserSeePost).
 *  - 안 읽음: 배지 규칙(공개 글 가운데 내가 쓰지 않았고 읽음 기록이 없는 글).
 */
import { Post, PostRead } from "../models/index.js";
import { canUserSeePost } from "./boards.js";

const idText = (value) => (value == null ? "" : String(value?._id ?? value));

/** @returns {Promise<{ total: number, unread: number }>} */
export const boardPostCounts = async (academyId, board, user, role) => {
  const me = idText(user?._id);
  const posts = await Post(academyId)
    .find({ board: board._id, isActive: true, $or: [{ isDraft: { $ne: true } }, { author: user._id }] })
    .select("_id author authorId permissionRead targetAudience isDraft isActive")
    .lean();
  const visible = posts.filter((post) => canUserSeePost(post, user, role));
  const pool = visible.filter((post) => post.isDraft !== true && idText(post.author) !== me).map((post) => post._id);
  if (!pool.length) return { total: visible.length, unread: 0 };
  const read = new Set((await PostRead(academyId).distinct("post", { user: user._id, post: { $in: pool } })).map(idText));
  return { total: visible.length, unread: pool.filter((id) => !read.has(idText(id))).length };
};
