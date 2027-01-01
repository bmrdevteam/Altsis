/**
 * 결재·회람 후보를 userId → 사람 Map으로 모은다.
 * 클라이언트가 보낸 이름·아이디 대신 서버가 정한 후보로 승인자와 회람자를 확인할 때 쓴다.
 */
import {
  getBoardWorkflowCandidates,
  isSeasonScopedBoard,
  resolveFormApprovalCandidates,
} from "./boards.js";
import { listSchoolApprovers, picksFromSchool } from "./schoolApprovers.js";

/**
 * 후보 목록들을 하나의 Map으로 합친다. 같은 userId는 처음 것만 남긴다.
 * @param {...Array<{ user?: any, userId?: string, userName?: string }>} lists
 * @returns {Map<string, { user: any, userId: string, userName: string }>}
 */
export const candidateMap = (...lists) => {
  const candidates = new Map();
  for (const list of lists) {
    for (const candidate of list || []) {
      const userId = candidate?.userId ? String(candidate.userId) : "";
      if (!userId || candidates.has(userId)) continue;
      candidates.set(userId, {
        user: candidate.user,
        userId,
        userName: candidate.userName || userId,
      });
    }
  }
  return candidates;
};

/**
 * 양식의 결재 후보와 보드의 회람 후보를 불러온다.
 * @param {string} academyId
 * @param {object} form
 * @param {object} board
 * @returns {Promise<{ approvalCandidates: Map<string, object>, circulationCandidates: Map<string, object> }>}
 */
export const loadWorkflowCandidateMaps = async (academyId, form, board) => {
  const workflow = await getBoardWorkflowCandidates(
    academyId,
    board,
    isSeasonScopedBoard(board) ? board.season : null
  );
  return {
    approvalCandidates: candidateMap(
      resolveFormApprovalCandidates(form, board, workflow.circulationCandidates),
      picksFromSchool(form) ? await listSchoolApprovers(academyId, board) : []
    ),
    circulationCandidates: candidateMap(workflow.circulationCandidates),
  };
};
