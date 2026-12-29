/**
 * 보드 글·댓글을 지우거나 고정할 수 있는지. 화면 API와 같은 규칙이다(Alter는 컨트롤러를 직접 불러 라우트 미들웨어를 거치지 않는다):
 * - 글 삭제: 작성자 또는 그 보드 학교의 관리자(controllers/posts.js remove).
 * - 글 고정·해제: 그 보드 학교의 관리자(routes/posts.js isAdManager + requirePostBoardSchoolManager).
 * - 댓글 고치기·지우기: 댓글 작성자 또는 그 보드 학교의 관리자(controllers/comments.js update·remove).
 */

import { isSchoolManager } from "../../utils/schoolManager.js";

const idText = (value) => String(value?._id ?? value ?? "");
const boardSchool = (board) => board?.school || board?.schoolId;

/** 내가 쓴 것인가(글·댓글 공통). */
export const isAuthorOf = (user, row) => Boolean(user && row?.author) && idText(row.author) === idText(user);

/** 이 보드 학교의 관리자인가. */
export const managesBoardSchool = (user, board) => Boolean(user) && isSchoolManager(user, boardSchool(board));

export const canDeletePost = (user, post, board) => isAuthorOf(user, post) || managesBoardSchool(user, board);
export const canPinPost = (user, board) => managesBoardSchool(user, board);
export const canChangeComment = (user, comment, board) => isAuthorOf(user, comment) || managesBoardSchool(user, board);
