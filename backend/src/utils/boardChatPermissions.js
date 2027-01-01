/**
 * 채팅방 참여자 여부
 * @param {Object} room
 * @param {string|ObjectId} userId
 * @returns {boolean}
 */
import { boardRoleFor, isMaker } from "../services/duty.js";
import { isSchoolManager } from "./schoolManager.js";

export const isRoomParticipant = (room, userId) => {
  if (!room?.participants || !userId) return false;
  const id = userId.toString();
  return room.participants.some((p) => p.user.toString() === id);
};

/**
 * Alt 보드에서 팀방 관리 가능 여부 (해당 학교 관리자/작성자/보드 생성자)
 * @param {Object} board
 * @param {Object} user
 * @returns {boolean}
 */
export const canManageBoardChatRooms = (board, user) => {
  if (!user) return false;
  if (isSchoolManager(user, board?.school || board?.schoolId)) return true;
  if (isMaker(user, board.creator)) return true;

  const userOid = user._id.toString();
  if (board.altBoardRole) {
    const altRole = boardRoleFor(
      user,
      typeof board.altBoardRole.get === "function"
        ? board.altBoardRole.get(userOid)
        : board.altBoardRole[userOid]
    );
    if (altRole === "admin" || altRole === "writer") return true;
  }
  return false;
};
