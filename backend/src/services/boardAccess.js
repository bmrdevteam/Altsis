/**
 * 한 사람이 보드를 읽고 쓸 수 있는지: 보드·글·댓글·채팅·AI 채팅 화면과 Alter가 같이 쓰는 판정.
 *
 * 2026-12-17 점검: 학기 보드 확인(canAccessSeasonBoard)은 보드 보기(controllers/boards.js find)에만 있었다.
 * 글·댓글·채팅·AI 채팅은 보드의 학기가 아니라 지금 학기 역할로 구성원을 판정해, 학생 그룹을 연 지난 학기 보드의 글을
 * 지금 학생이 검색·주소로 읽을 수 있었다. 규칙을 여기 한 곳에 둔다(보드 목록 services/boardList.js와 같은 규칙):
 *  - 학기 보드는 그 학기에 등록된 사람만(학교 관리자·만든 사람은 예외, canAccessSeasonBoardFromRoles).
 *  - 역할은 학기 보드면 그 학기의 역할, 아니면 지금 학기의 역할(resolveBoardSeasonRole).
 *  - 읽기·댓글은 구성원(isBoardMember), 쓰기는 작성자(isBoardWriter).
 * 글 하나를 볼 수 있는지는 이 판정 위에 글 열람 권한(canUserSeePost)을 더한다(services/livePostBoard.js loadReadablePost).
 *
 * 양식·응답도 같은 판정을 쓴다. 결과(allowed·role)를 「보드 보는 사람(viewer)」으로 양식 판정
 * (services/altForms.js getAltBoardRole·isFormMember·canViewAllRows 등)에 그대로 넘기면, 학기 확인을 통과하지 못한
 * 사람에게는 보드 역할이 없다. 2026-12-18: 양식은 지금 학기 역할(Alter 도구) 또는 학기 역할만(화면) 보아,
 * 지난 학기 보드 활동이 그 학기에 등록이 없는 교사에게 Alter로 보였다(계약 시험 read_activity 「1학기 회고」).
 */
import {
  canAccessSeasonBoardFromRoles,
  isBoardMember,
  isBoardWriter,
  loadUserSeasonRoles,
  resolveBoardSeasonRole,
} from "./boards.js";
import { loadSchoolTimeZone } from "./academyTimeZone.js";

const NO_ACCESS = Object.freeze({ allowed: false, role: null, canRead: false, canWrite: false });

/** 등록을 이미 읽은 뒤 보드 하나를 판정한다. allowed는 학기 확인을 통과했는지. */
const judge = (board, user, { roleBySeason, registeredSeasonIds, currentRole }) => {
  if (!canAccessSeasonBoardFromRoles(board, user, registeredSeasonIds)) return NO_ACCESS;
  const role = resolveBoardSeasonRole(board, roleBySeason, currentRole);
  return { allowed: true, role, canRead: isBoardMember(board, user, role), canWrite: isBoardWriter(board, user, role) };
};

/**
 * 여러 보드를 판정한다(검색·Alter 목록). 학교마다 등록을 한 번만 읽는다.
 * @param {string} academyId
 * @param {Object} user
 * @returns {(board: Object) => Promise<{ allowed: boolean, role: string|null, canRead: boolean, canWrite: boolean }>}
 */
export const boardAccessJudge = (academyId, user) => {
  const bySchool = new Map();
  let timeZone; // 학원의 시간대는 학교가 여럿이어도 한 번만 읽는다
  return async (board) => {
    const schoolId = String(board?.schoolId || "");
    if (!bySchool.has(schoolId)) {
      timeZone ??= loadSchoolTimeZone(academyId);
      bySchool.set(schoolId, loadUserSeasonRoles(academyId, board.schoolId, user, timeZone));
    }
    return judge(board, user, await bySchool.get(schoolId));
  };
};

/**
 * 보드 하나를 판정한다.
 * @param {string} academyId
 * @param {Object} board
 * @param {Object} user
 * @returns {Promise<{ allowed: boolean, role: string|null, canRead: boolean, canWrite: boolean }>}
 */
export const boardAccess = (academyId, board, user) => boardAccessJudge(academyId, user)(board);
