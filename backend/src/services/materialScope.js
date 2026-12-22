/**
 * 자료 목록(#2386)의 범위: 이 요청에서 이 사람이 읽을 수 있는 보드와 채팅방을 정한다.
 * 새 권한 규칙은 없다. 화면과 같은 판정을 부른다.
 *  - 보드: 보드 접근(services/boardAccess.js). 전체 범위는 보드 목록 화면과 같은 보드(services/boardList.js).
 *  - 채팅방: 참여자(utils/boardChatPermissions.js isRoomParticipant). 보드 채팅방은 그 보드를 읽을 수 있고
 *    보드 채팅이 켜져 있을 때만. 보드 밖 채팅방은 학원 채팅이 켜져 있을 때만.
 *  - 기능 켜짐(features): 학원의 보드·채팅 켜짐은 middleware/material.js가 읽어 넘긴다. 학교의 보드 꺼짐은 여기서 본다.
 */
import mongoose from "mongoose";
import { ChatRoom, School } from "../models/index.js";
import { FIELD_INVALID, FIELD_REQUIRED, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { boardAccess, boardAccessJudge } from "./boardAccess.js";
import { listBoardsOnScreen } from "./boardList.js";
import { findLiveBoard } from "./liveFormBoard.js";
import { isRoomParticipant } from "../utils/boardChatPermissions.js";

export const MATERIAL_SCOPES = Object.freeze(["board", "room", "all"]);

const ROOM_FIELDS = "name type isGeneral board participants.user participants.userName";
const fail = (status, message) => ({ error: { status, message } });
const isId = (value) => typeof value === "string" && mongoose.Types.ObjectId.isValid(value);
/** 보드 채팅이 켜졌는지. 기본은 꺼짐이라(models/Board.js), 칸이 없는 옛 보드를 lean으로 읽어도 꺼진 것으로 본다. */
export const boardChatOn = (board) => board?.chatEnabled === true;
const BOARD_OFF = "BOARD_NOT_ENABLED";
const CHAT_OFF = "CHAT_NOT_ENABLED";

/** 보드의 학교에서 보드 기능을 껐는지(middleware/board.js와 같은 조건). */
const schoolBoardOff = async (academyId, board) => {
  const school = await School(academyId).findById(board.school).select("boardEnabled").lean();
  return school?.boardEnabled === false;
};

/** 보드 채팅방 가운데 내가 참여한 방. */
const myBoardRooms = (academyId, boardIds, user) =>
  boardIds.length
    ? ChatRoom(academyId)
        .find({ type: "board", board: { $in: boardIds }, isActive: true, "participants.user": user._id })
        .select(ROOM_FIELDS)
        .lean()
    : [];

const boardScope = async ({ academyId, user, features, boardId }) => {
  if (!isId(boardId)) return fail(400, boardId ? FIELD_INVALID("board") : FIELD_REQUIRED("board"));
  if (!features.board) return fail(403, BOARD_OFF);
  const board = await findLiveBoard(academyId, boardId);
  if (!board) return fail(404, __NOT_FOUND("board"));
  if (await schoolBoardOff(academyId, board)) return fail(403, BOARD_OFF);
  const access = await boardAccess(academyId, board, user);
  if (!access.canRead) return fail(403, PERMISSION_DENIED);
  const rooms = boardChatOn(board) ? await myBoardRooms(academyId, [board._id], user) : [];
  return { boards: [{ board, access }], rooms, school: null };
};

const roomScope = async ({ academyId, user, features, roomId }) => {
  if (!isId(roomId)) return fail(400, roomId ? FIELD_INVALID("room") : FIELD_REQUIRED("room"));
  const room = await ChatRoom(academyId).findById(roomId).select(`${ROOM_FIELDS} isActive`).lean();
  if (!room || room.isActive === false) return fail(404, __NOT_FOUND("room"));
  if (!isRoomParticipant(room, user._id)) return fail(403, PERMISSION_DENIED);
  if (!room.board) {
    return features.chat ? { boards: [], rooms: [room], roomBoards: [], school: null } : fail(403, CHAT_OFF);
  }
  if (!features.board) return fail(403, BOARD_OFF);
  const board = await findLiveBoard(academyId, room.board);
  if (!board) return fail(404, __NOT_FOUND("board"));
  if (await schoolBoardOff(academyId, board)) return fail(403, BOARD_OFF);
  const access = await boardAccess(academyId, board, user);
  if (!access.canRead || !boardChatOn(board)) return fail(403, PERMISSION_DENIED);
  // 방 범위는 그 방의 파일만 본다. 보드는 출처 이름을 붙이는 데만 쓴다.
  return { boards: [], rooms: [room], roomBoards: [board], school: null };
};

const allScope = async ({ academyId, user, features, schoolId, seasonId }) => {
  if (!isId(schoolId)) return fail(400, schoolId ? FIELD_INVALID("school") : FIELD_REQUIRED("school"));
  if (seasonId && !isId(seasonId)) return fail(400, FIELD_INVALID("season"));
  const school = await School(academyId).findById(schoolId);
  if (!school) return fail(404, __NOT_FOUND("school"));

  const boardsOn = features.board && school.boardEnabled !== false;
  const listed = boardsOn
    ? await listBoardsOnScreen({ academyId, school, user, seasonId: seasonId || null, lean: true })
    : [];
  const judge = boardAccessJudge(academyId, user);
  const boards = [];
  for (const board of listed) {
    const access = await judge(board);
    if (access.canRead) boards.push({ board, access });
  }

  const chatBoardIds = boards.filter(({ board }) => boardChatOn(board)).map(({ board }) => board._id);
  const [boardRooms, otherRooms] = await Promise.all([
    myBoardRooms(academyId, chatBoardIds, user),
    features.chat
      ? ChatRoom(academyId)
          .find({ type: { $in: ["direct", "group"] }, isActive: true, "participants.user": user._id })
          .select(ROOM_FIELDS)
          .lean()
      : [],
  ]);
  return { boards, rooms: [...boardRooms, ...otherRooms], school };
};

/**
 * 범위를 정한다.
 * @param {{ academyId: string, user: Object, features: { board: boolean, chat: boolean }, scope: string, boardId?: string, roomId?: string, schoolId?: string, seasonId?: string }} args
 * @returns {Promise<{ boards?: { board: Object, access: Object }[], rooms?: Object[], roomBoards?: Object[], school?: Object|null, error?: { status: number, message: string } }>}
 *   boards는 글 첨부·내 응답을 읽을 보드, rooms는 파일을 읽을 채팅방, school은 Alter 결과물을 읽을 학교(전체 범위만).
 */
export const resolveMaterialScope = (args) => {
  if (args.scope === "board") return boardScope(args);
  if (args.scope === "room") return roomScope(args);
  if (args.scope === "all") return allScope(args);
  return Promise.resolve(fail(400, FIELD_INVALID("scope")));
};
