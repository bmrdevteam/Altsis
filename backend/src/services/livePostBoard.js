/**
 * 보드 글은 글이 살아 있고 그 글의 보드도 살아 있을 때만 있는 것으로 본다.
 * 양식·응답의 loadLiveFormBoard와 같은 규칙(같은 폴더 liveFormBoard.js)을 글·댓글·설문 응답 화면에 쓴다.
 * 지운 보드(isActive false)에 남은 글은 읽기·쓰기 모두 404로 막는다. Alter 도구는 처음부터 살아 있는 보드만 찾는다(boardTargets.js).
 */
import { Post } from "../models/index.js";
import { __NOT_FOUND } from "../messages/index.js";
import { findLiveBoard } from "./liveFormBoard.js";

export const loadLivePostBoard = async (academyId, postId, { lean = false } = {}) => {
  const query = Post(academyId).findById(postId);
  const post = await (lean ? query.lean() : query);
  if (!post || !post.isActive) return { error: { status: 404, message: __NOT_FOUND("post") } };
  const board = await findLiveBoard(academyId, post.board);
  if (!board) return { error: { status: 404, message: __NOT_FOUND("board") } };
  return { post, board };
};
