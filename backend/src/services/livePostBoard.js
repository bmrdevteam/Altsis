/**
 * 보드 글은 글이 살아 있고 그 글의 보드도 살아 있을 때만 있는 것으로 본다.
 * 양식·응답의 loadLiveFormBoard와 같은 규칙(같은 폴더 liveFormBoard.js)을 글·댓글·설문 응답 화면에 쓴다.
 * 지운 보드(isActive false)에 남은 글은 읽기·쓰기 모두 404로 막는다. Alter 도구는 처음부터 살아 있는 보드만 찾는다(boardTargets.js).
 *
 * 글 하나를 읽는 화면(글 보기·댓글·설문 응답 등)은 loadReadablePost로 보드 접근(services/boardAccess.js)과
 * 글 열람 권한(canUserSeePost)까지 한 번에 확인한다. 2026-12-17 점검: 댓글이 보드 구성원인지만 보고 글 열람 권한을
 * 보지 않아, 고른 사람만 보는 글·남의 비공개 초안의 댓글을 글 id로 읽고 달 수 있었다.
 */
import mongoose from "mongoose";
import { Board, Post } from "../models/index.js";
import { __NOT_FOUND, PERMISSION_DENIED } from "../messages/index.js";
import { findLiveBoard, isLiveDoc } from "./liveFormBoard.js";
import { boardAccess, boardAccessJudge } from "./boardAccess.js";
import { canUserSeePost } from "./boards.js";
import { withPostVisibilityFields } from "./postVisibilityFields.js";

export const loadLivePostBoard = async (academyId, postId, { lean = false } = {}) => {
  const query = Post(academyId).findById(postId);
  const post = await (lean ? query.lean() : query);
  if (!post || !post.isActive) return { error: { status: 404, message: __NOT_FOUND("post") } };
  const board = await findLiveBoard(academyId, post.board);
  if (!board) return { error: { status: 404, message: __NOT_FOUND("board") } };
  return { post, board };
};

const DENIED = Object.freeze({ status: 403, message: PERMISSION_DENIED });

/**
 * 이 사람이 읽을 수 있는 글: 살아 있는 글·보드(없으면 404) + 보드 접근 + 글 열람 권한(안 되면 403).
 * @returns {Promise<{ post?: Object, board?: Object, role?: string|null, access?: Object, error?: { status: number, message: string } }>}
 */
export const loadReadablePost = async (academyId, postId, user, { lean = false } = {}) => {
  const { post, board, error } = await loadLivePostBoard(academyId, postId, { lean });
  if (error) return { error };
  const access = await boardAccess(academyId, board, user);
  if (!access.canRead || !canUserSeePost(post, user, access.role)) return { error: DENIED };
  return { post, board, role: access.role, access };
};

/**
 * 글 id 가운데 이 사람이 읽을 수 있는 것만(댓글 수 일괄 조회 등). 지운 글·지운 보드·못 보는 글은 뺀다.
 * @param {string} academyId
 * @param {string[]} postIds
 * @param {Object} user
 * @returns {Promise<Set<string>>}
 */
export const readablePostIds = async (academyId, postIds, user) => {
  const ids = [...new Set(postIds.map(String))].filter((id) => mongoose.Types.ObjectId.isValid(id));
  if (!ids.length) return new Set();
  const posts = await Post(academyId)
    .find({ _id: { $in: ids }, isActive: true })
    .select(withPostVisibilityFields())
    .lean();
  const boardIds = [...new Set(posts.map((post) => String(post.board)))];
  const boards = await Board(academyId).find({ _id: { $in: boardIds } }).lean();
  const liveBoards = new Map(boards.filter(isLiveDoc).map((board) => [String(board._id), board]));
  const judge = boardAccessJudge(academyId, user);
  const readable = new Set();
  for (const post of posts) {
    const board = liveBoards.get(String(post.board));
    if (!board) continue;
    const access = await judge(board);
    if (access.canRead && canUserSeePost(post, user, access.role)) readable.add(String(post._id));
  }
  return readable;
};
