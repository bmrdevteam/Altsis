/**
 * 「이 보드에서 다른 보드로 글을 옮기려면 어떤 보드로 옮길 수 있어? 아직 옮기지는 말고 후보만」에 답할 사실(#1261 28라운드).
 *
 * 옮길 후보는 write_post move가 moveChoices로 코드가 센다. 그런데 「옮기지는 말고」라고 하면 모델이 쓰기 도구를 부르지
 * 않고 보드 목록만 보고 지금 보드를 후보로 답했다. 쓰기 도구를 부르게 기대는 대신, 옮기기를 묻는 말이면 턴 앞에
 * 같은 moveChoices로 후보를 미리 세어 둔다. 정규식 대신 낱말 목록(#870 래칫).
 */

import { isBoardWriter } from "../../../services/boards.js";
import { loadManageableBoards, moveChoices } from "./boardTargets.js";

const MOVE_WORDS = ["옮기", "옮겨", "옮길", "옮겨질", "이동"];
const BOARD_WORDS = ["보드", "게시판"];
const ID_RE = /^[a-f0-9]{24}$/i;

/** 보드 사이에 글을 옮기는 일을 말하는가. */
export const asksMoveBoards = (message = "") => {
  const text = String(message || "");
  return MOVE_WORDS.some((word) => text.includes(word)) && BOARD_WORDS.some((word) => text.includes(word));
};

/** 내가 글을 쓸 수 있는 보드(write_post 옮기기와 같은 기준). */
const loadWritable = (ctx) =>
  ctx.deps?.loadWritableBoards ? ctx.deps.loadWritableBoards(ctx) : loadManageableBoards(ctx, { check: (board, user) => isBoardWriter(board, user, "teacher") });

/**
 * 보드 화면에서 옮기기를 물으면 옮길 수 있는 보드 후보를 턴 앞 사실(note)과 답이 지킬 사실(facts)로. 아니면 빈 값.
 * 턴 앞 사실만 주었더니 모델이 지금 보드를 첫 후보로 대고 4곳이라 답했다(#1261 30라운드). 같은 수·이름을
 * mustSay로 실어, 답이 그 수를 말하지 않으면 한 번 돌려보내 다시 쓰게 한다(core/counts).
 * @returns {Promise<{ note: string, mustSay: object[] }>}
 */
export const loadMoveBoards = async (ctx, message) => {
  const boardId = String(ctx?.pageContext?.boardId || "");
  if (!ID_RE.test(boardId) || !asksMoveBoards(message)) return { note: "", mustSay: [] };
  try {
    const boards = await loadWritable(ctx);
    const from = (boards || []).find((board) => String(board?._id) === boardId) || { _id: boardId };
    const choices = moveChoices(boards, from, null);
    return {
      note: `[글을 옮길 수 있는 보드(코드가 셈, write_post 옮기기와 같은 기준)]\n${choices.summary}\n후보를 물으면 이 수와 이름으로만 답하고, 지금 보드는 후보로 대지 마세요.`,
      mustSay: choices.mustSay || [],
    };
  } catch {
    return { note: "", mustSay: [] };
  }
};

/** 턴 앞 사실 글만. */
export const loadMoveBoardsNote = async (ctx, message) => (await loadMoveBoards(ctx, message)).note;
