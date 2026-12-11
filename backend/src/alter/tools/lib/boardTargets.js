/**
 * 활동을 만들 보드 고르기. 화면의 「활동 만들기」 버튼이 보이는 보드(canManageForm)만 후보다.
 * 보드 범위는 보드 목록과 같다: 이 학교의 활성 보드 중 학교 범위이거나 이번 학기 범위인 것.
 */

import { Board } from "../../../models/index.js";
import { canManageForm } from "../../../services/altForms.js";
import { titlePattern } from "./settingsCatalog.js";

const ID_RE = /^[a-f0-9]{24}$/i;

export const boardLabel = (board) => String(board?.name || board?.title || "보드");

const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();

/** 이 학교에서 사용자가 활동을 만들 수 있는 보드 전체. */
export const loadManageableBoards = async (ctx) => {
  const schoolId = ctx.school?._id || ctx.schoolId;
  if (!schoolId || !ctx.academyId || !ctx.user) return [];
  const seasonId = String(ctx.seasonId || ctx.season?._id || "");
  const boards = await Board(ctx.academyId).find({
    school: schoolId,
    isActive: true,
    boardMode: "alt",
    $or: [
      { scope: "school" },
      { scope: { $exists: false } },
      { scope: null },
      ...(ID_RE.test(seasonId) ? [{ scope: "season", season: seasonId }] : []),
    ],
  });
  return boards.filter((board) => canManageForm(board, ctx.user));
};

/**
 * 말한 보드 이름으로 고른다. 이름이 없으면 지금 연 보드, 그것도 없고 만들 수 있는 보드가 하나뿐이면 그 보드.
 * @returns {{ board?: object, candidates?: object[], error?: string }}
 */
export const pickBoard = (boards, query, openBoardId = "") => {
  const list = Array.isArray(boards) ? boards : [];
  if (!list.length) {
    return { error: "활동을 만들 수 있는 보드가 없습니다. 보드 관리자나 작성자로 지정된 보드에서만 활동을 만들 수 있습니다." };
  }
  const text = String(query || "").trim();
  if (!text) {
    const open = list.find((board) => String(board._id) === String(openBoardId || ""));
    if (open) return { board: open };
    if (list.length === 1) return { board: list[0] };
    return { candidates: list.slice(0, 6) };
  }
  if (ID_RE.test(text)) {
    const byId = list.find((board) => String(board._id) === text);
    return byId ? { board: byId } : { candidates: list.slice(0, 6) };
  }
  const exact = list.filter((board) => squash(boardLabel(board)) === squash(text));
  if (exact.length === 1) return { board: exact[0] };
  const pattern = titlePattern(text);
  const partial = list.filter((board) => pattern?.test(boardLabel(board)) || squash(text).includes(squash(boardLabel(board))));
  if (partial.length === 1) return { board: partial[0] };
  if (partial.length > 1) return { candidates: partial.slice(0, 6) };
  return { candidates: list.slice(0, 6), missed: true };
};

/** 고를 보드가 여럿일 때 모델에게 주는 말. 목록은 이름만(보드 안의 글·명단은 넣지 않는다). */
export const boardChoiceNote = (candidates, { missed = false, query = "" } = {}) => {
  const names = candidates.map((board) => `「${boardLabel(board)}」`).join(", ");
  const lead = missed ? `「${String(query).slice(0, 40)}」 이름의 보드를 찾지 못했습니다.` : "어느 보드에 만들지 정해야 합니다.";
  return `${lead} 활동을 만들 수 있는 보드: ${names}. 사용자에게 어느 보드인지 한 문장으로 묻고, 답을 받으면 board에 그 이름을 넣어 다시 부르세요.`;
};
