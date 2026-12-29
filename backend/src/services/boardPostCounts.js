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
import { withPostVisibilityFields } from "./postVisibilityFields.js";

const idText = (value) => (value == null ? "" : String(value?._id ?? value));

/** @returns {Promise<{ total: number, unread: number }>} */
export const boardPostCounts = async (academyId, board, user, role) => {
  const me = idText(user?._id);
  const posts = await Post(academyId)
    .find({ board: board._id, isActive: true, $or: [{ isDraft: { $ne: true } }, { author: user._id }] })
    .select(withPostVisibilityFields("_id isActive"))
    .lean();
  const visible = posts.filter((post) => canUserSeePost(post, user, role));
  const pool = visible.filter((post) => post.isDraft !== true && idText(post.author) !== me).map((post) => post._id);
  if (!pool.length) return { total: visible.length, unread: 0 };
  const read = new Set((await PostRead(academyId).distinct("post", { user: user._id, post: { $in: pool } })).map(idText));
  return { total: visible.length, unread: pool.filter((id) => !read.has(idText(id))).length };
};

/**
 * 글마다 작성자 말고 읽은 사람 수와 내가 읽었는지(#1759). 읽음 기록(PostRead)은 공개 글을 작성자가 아닌 사람이
 * 열 때만 남는다(controllers/posts.js). 그래서 비공개 초안은 늘 0명이다. Alter가 「아무도 안 읽은 글」을 물으면
 * 근거 없이 「없습니다」라고 했다. 이름은 주지 않고 수만 준다.
 * @returns {Promise<Map<string, { others: number, mine: boolean }>>}
 */
export const postReaders = async (academyId, posts, user) => {
  const me = idText(user?._id);
  const ids = posts.map((post) => post._id);
  if (!ids.length) return new Map();
  const rows = await PostRead(academyId).aggregate([
    { $match: { post: { $in: ids } } },
    { $group: { _id: "$post", users: { $addToSet: "$user" } } },
  ]);
  const byPost = new Map(rows.map((row) => [idText(row._id), (row.users || []).map(idText)]));
  return new Map(
    posts.map((post) => {
      const users = byPost.get(idText(post._id)) || [];
      const author = idText(post.author);
      return [idText(post._id), { others: users.filter((one) => one !== author).length, mine: author === me || users.includes(me) }];
    })
  );
};
