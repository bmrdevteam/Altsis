/**
 * 보드 글을 고칠 수 있는 사람(게시글 수정 API와 Alter write_post가 같이 쓴다).
 * 글쓴이는 자기 글을 고친다. 공개된 글은 그 보드 학교의 학교 관리자도 제목·본문을 고칠 수 있다.
 * 비공개 초안은 글쓴이만 본다.
 *
 * 2026-12-16 #1311: 관리자 화면에는 「문서 수정」이 보이는데 Alter는 내 글만 찾아
 * "작성자가 본인이 아니어서 고칠 수 없다"고 답했다. 규칙이 두 곳에 따로 있어서였다.
 */

import { isSchoolManager } from "../utils/schoolManager.js";

const idText = (value) => String(value?._id ?? value ?? "");

/** 보드가 속한 학교(school 또는 옛 schoolId). */
export const postBoardSchool = (board) => board?.school || board?.schoolId;

/** 이 사용자가 쓴 글인가. */
export const isPostAuthor = (user, post) => Boolean(post?.author) && idText(post.author) === idText(user);

/** 이 글의 제목·본문을 고칠 수 있는가. */
export const canEditPost = (user, post, board) => {
  if (!user || !post) return false;
  if (isPostAuthor(user, post)) return true;
  if (post.isDraft) return false;
  return isSchoolManager(user, postBoardSchool(board));
};

/** 한 보드에서 고칠 수 있는 글을 찾는 조건(Post.find에 더한다). */
export const editablePostQuery = (user, board) =>
  isSchoolManager(user, postBoardSchool(board))
    ? { $or: [{ author: user._id }, { isDraft: { $ne: true } }] }
    : { author: user._id };
