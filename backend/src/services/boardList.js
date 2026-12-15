/**
 * 보드 목록 화면(GET /api/boards, 관리 모드가 아닌 목록)에 보이는 보드. 화면 컨트롤러와 Alter가 같이 쓴다.
 *
 * 2026-12-15 #1189: 보드 화면에는 「Altsis 개발팀」 1개가 보이는데 Alter는 8개를 세었다. Alter의 학사 검색은
 * 학교 관리자 우회(isBoardMember staffBypass)로, 학기 범위 없이 보드를 읽었기 때문이다. 화면 목록의 규칙이
 * 컨트롤러 안에만 있어 다른 곳이 따라 할 수 없었다. 규칙을 여기 한 곳에 둔다:
 *  - 이 학교의 활성 보드 중 학교 범위이거나 이번 학기 범위인 것.
 *  - 학기 보드는 그 학기에 등록된 사람(운영 예외 포함)만.
 *  - 관리자도 실제 구성원·만든 사람·기본 보드일 때만 목록에 든다(isBoardMemberAsUser). 관리자는 주소로 다른 보드도
 *    열 수 있지만(상세 isBoardMember) 목록에는 없다.
 *  - 수업 보드는 그 수업의 학기가 이번 학기일 때만.
 */

import { Board, Syllabus } from "../models/index.js";
import {
  canAccessSeasonBoardFromRoles,
  isBoardMemberAsUser,
  loadUserSeasonRoles,
  resolveBoardSeasonRole,
} from "./boards.js";

/** 목록 화면의 보드 조건(학교·활성·범위). */
export const boardListFilter = (schoolId, seasonId) => ({
  school: schoolId,
  isActive: true,
  $or: [
    { scope: "school" },
    { scope: { $exists: false } },
    { scope: null },
    ...(seasonId ? [{ scope: "season", season: seasonId }] : []),
  ],
});

/** 수업 보드는 그 수업의 학기에서만 보인다. 수업의 학기를 한 번에 읽는다. */
const courseSeasons = async (academyId, boards) => {
  const ids = [...new Set(boards.map((board) => String(board.syllabus || "")).filter(Boolean))];
  if (!ids.length) return new Map();
  const rows = await Syllabus(academyId).find({ _id: { $in: ids } }).select("season").lean();
  return new Map((rows || []).map((row) => [String(row._id), String(row.season || "")]));
};

/**
 * 보드 목록 화면에 보이는 보드(정렬도 화면과 같음).
 * @param {{ academyId: string, school: { _id: unknown, schoolId: string }, user: object, seasonId?: unknown, lean?: boolean }} args
 * @returns {Promise<object[]>} 보드 문서(lean이면 일반 객체)
 */
export const listBoardsOnScreen = async ({ academyId, school, user, seasonId = null, lean = false }) => {
  if (!academyId || !school?._id || !user?._id) return [];
  const season = seasonId ? String(seasonId) : null;
  const { roleBySeason, registeredSeasonIds, currentRole } = await loadUserSeasonRoles(academyId, school.schoolId, user);
  const role = season ? roleBySeason.get(season) || null : currentRole;
  let query = Board(academyId).find(boardListFilter(school._id, season)).sort({ isDefault: -1, boardType: 1, order: 1, createdAt: 1 });
  if (lean) query = query.lean();
  const boards = (await query) || [];
  const visible = boards.filter(
    (board) =>
      canAccessSeasonBoardFromRoles(board, user, registeredSeasonIds) &&
      isBoardMemberAsUser(board, user, resolveBoardSeasonRole(board, roleBySeason, role))
  );
  if (!season) return visible;
  const seasons = await courseSeasons(academyId, visible);
  return visible.filter((board) => {
    if (!board.syllabus) return true;
    const courseSeason = seasons.get(String(board.syllabus)) || String(board.season || "");
    return courseSeason === season;
  });
};
