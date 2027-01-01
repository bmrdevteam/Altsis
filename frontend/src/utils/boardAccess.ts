/** 보드에서 이 사람이 할 수 있는 일. 서버(services/boardAccess)와 같은 규칙이고, 판정은 서버가 다시 한다. */
import { getMyAltBoardRole } from "pages/boards/altBoard/formAccess";
import { TBoard } from "types/board";
import { TUser } from "types/users";
import { isMaker, roleOnBoard } from "utils/duty";
import { isSchoolManager } from "utils/schoolManager";

type TWho = Pick<TUser, "_id" | "auth" | "userId" | "schools" | "isParent"> | null | undefined;

/** 보드를 관리할 수 있는가: 학교 관리자, 만든 사람, 보드 관리자 */
export const canManageBoard = (board: TBoard | null | undefined, user: TWho): boolean =>
  !!board &&
  !!user &&
  (isSchoolManager(user, board.school || board.schoolId) || isMaker(user, board.creator) || roleOnBoard(user, board) === "admin");

/** 문서를 쓸 수 있는가 */
export const canWriteBoard = (board: TBoard | null | undefined, user: TWho): boolean => {
  if (!board || !user) return false;
  if (canManageBoard(board, user)) return true;
  if (board.writers?.users?.some(({ userId }) => userId === user.userId)) return true;
  return roleOnBoard(user, board) === "writer";
};

/** 활동을 만들고 고칠 수 있는가 */
export const canManageActivities = (board: TBoard, user: TWho, schoolRole?: string | null): boolean => {
  const role = getMyAltBoardRole(board, user, schoolRole);
  return role === "admin" || role === "writer" || isSchoolManager(user, board.school || board.schoolId);
};
