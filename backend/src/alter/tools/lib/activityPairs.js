/**
 * 보드 활동 탭에 보이는 활동 쌍 { form, board } (#1724).
 * read_activity는 전에 응답 열람 규칙(submissionStatus.js readableFormPairs, canViewAllRows)으로 활동을 찾아,
 * 활동 탭에는 보이는데 응답을 다 볼 권한이 없는 활동을 「못 찾음」으로 답했다. 반대로 남의 비공개 초안은 보였다.
 * 활동을 읽는 일은 활동 탭과 같은 규칙(services/boardActivityList.js)을 따른다. 웹앱 활동은 활동 탭에 없으니 뺀다.
 * 보드마다 보드 판정(services/boardAccess.js)을 거친다. 전에는 모든 보드에 지금 학기 역할을 넘겨, 그 학기에 등록이 없는
 * 교사에게 지난 학기 보드 활동이 보였다(2026-12-18, 계약 시험 read_activity 「1학기 회고」).
 * 응답자로만 보는 활동은 정답을 활동 화면과 같은 때에만 싣는다(services/quizReveal.js).
 */
import { AltForm, Board } from "../../../models/index.js";
import { boardAccessJudge } from "../../../services/boardAccess.js";
import { isBoardAppForm, isOnBoardActivityList } from "../../../services/boardActivityList.js";
import { canViewAllRows } from "../../../services/altForms.js";
import { formForViewer, submittedFormIds } from "../../../services/quizReveal.js";

const idText = (value) => (value == null ? "" : String(value?._id ?? value));

/**
 * @param {Object} args
 * @param {(board: Object) => Promise<{ allowed: boolean, role: string|null }>} [args.judge] 보드 판정(시험에서 바꿔 끼운다)
 * @param {Object[]} [args.boards] 이 보드들만 본다(이미 읽은 보드). 없으면 학교의 보드 모두.
 */
export const boardActivityPairs = async ({ academyId, user, schoolId, judge = boardAccessJudge(academyId, user), boards: given }) => {
  if (!given && !schoolId) return { visible: [] };
  const boards = given || (await Board(academyId)
    .find({ school: schoolId, isActive: { $ne: false } })
    .limit(400)
    .lean());
  if (!boards?.length) return { visible: [] };
  const boardById = new Map(boards.map((board) => [idText(board._id), board]));
  const forms = await AltForm(academyId)
    .find({ board: { $in: boards.map((board) => board._id) }, isActive: true })
    .limit(500)
    .lean();
  const visible = [];
  for (const form of forms || []) {
    const board = boardById.get(idText(form.board));
    if (!board || isBoardAppForm(form)) continue;
    const viewer = await judge(board);
    if (isOnBoardActivityList(form, board, user, viewer)) visible.push({ form, board, canSeeFull: canViewAllRows(form, board, user, viewer) });
  }
  const answering = visible.filter((one) => !one.canSeeFull && one.form.settings?.quizMode).map((one) => one.form._id);
  const submitted = await submittedFormIds(academyId, user._id, answering);
  return {
    visible: visible.map(({ form, board, canSeeFull }) => ({ form: formForViewer(form, { canSeeFull, submitted: submitted.has(idText(form._id)) }), board })),
  };
};
