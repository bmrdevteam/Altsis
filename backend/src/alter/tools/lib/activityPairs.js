/**
 * 보드 활동 탭에 보이는 활동 쌍 { form, board } (#1724).
 * read_activity는 전에 응답 열람 규칙(submissionStatus.js readableFormPairs, canViewAllRows)으로 활동을 찾아,
 * 활동 탭에는 보이는데 응답을 다 볼 권한이 없는 활동을 「못 찾음」으로 답했다. 반대로 남의 비공개 초안은 보였다.
 * 활동을 읽는 일은 활동 탭과 같은 규칙(services/boardActivityList.js)을 따른다. 웹앱 활동은 활동 탭에 없으니 뺀다.
 */
import { AltForm, Board } from "../../../models/index.js";
import { isBoardAppForm, isOnBoardActivityList } from "../../../services/boardActivityList.js";

const idText = (value) => (value == null ? "" : String(value?._id ?? value));

export const boardActivityPairs = async ({ academyId, user, schoolRole, schoolId }) => {
  if (!schoolId) return { visible: [] };
  const boards = await Board(academyId)
    .find({ school: schoolId, isActive: { $ne: false } })
    .limit(400)
    .lean();
  if (!boards?.length) return { visible: [] };
  const boardById = new Map(boards.map((board) => [idText(board._id), board]));
  const forms = await AltForm(academyId)
    .find({ board: { $in: boards.map((board) => board._id) }, isActive: true })
    .limit(500)
    .lean();
  const visible = [];
  for (const form of forms || []) {
    const board = boardById.get(idText(form.board));
    if (board && !isBoardAppForm(form) && isOnBoardActivityList(form, board, user, schoolRole)) visible.push({ form, board });
  }
  return { visible };
};
