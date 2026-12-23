/**
 * BoardChatWorkspaceAPI namespace
 * @namespace APIs.BoardChatWorkspaceAPI
 *
 * @description 보드 채팅 워크스페이스 기능: 메시지 수정·반응, 방 공지 고정, 방별 알림 끄기.
 * 보드 멤버·방 참여자 확인은 boardChats 컨트롤러의 도우미를 같이 쓴다.
 */
import { logger } from "../log/logger.js";
import { ChatMessage } from "../models/index.js";
import { canManageBoardChatRooms } from "../services/boardChat.js";
import {
  buildRoomNotice,
  canPinAsNotice,
  getEditError,
  syncLastMessageWithEdit,
  syncNoticeWithMessage,
} from "../services/boardChatMessageEdit.js";
import {
  emitChatEvent,
  serializeReactions,
  toggleMessageReaction,
} from "../services/chatMessageExtras.js";
import { getIoChat } from "../utils/webSocket.js";
import {
  FIELD_REQUIRED,
  PERMISSION_DENIED,
  __NOT_FOUND,
} from "../messages/index.js";
import { getBoardAndVerifyMember, getVerifiedRoom } from "./boardChats.js";

const SERVER_ERROR = "서버 오류가 발생했습니다.";

/** 보드 멤버 + 방 참여자 확인. 실패하면 응답을 보내고 null */
const loadBoardRoom = async (req, res) => {
  const { board, error } = await getBoardAndVerifyMember(req);
  if (error) {
    res.status(error.status).send({ message: error.message });
    return null;
  }
  const { room, error: roomError } = await getVerifiedRoom(req, board);
  if (roomError) {
    res.status(roomError.status).send({ message: roomError.message });
    return null;
  }
  return { board, room };
};

const emitNotice = (req, room) =>
  emitChatEvent({
    ioChat: getIoChat(),
    academyId: req.user.academyId,
    participants: room.participants,
    event: "room_notice", // 고친 사람에게도: 대화방과 스레드 창이 저마다 목록을 가져 한쪽만 바뀌었다(#2665)
    payload: { room: room._id, notice: room.notice || null },
  });

/**
 * @memberof APIs.BoardChatWorkspaceAPI
 * @function UBoardChatMessage API
 * @description 내 글 메시지 고치기. 고친 메시지에는 "수정됨"이 붙고, 공지·목록 미리보기도 같이 바뀐다.
 * PUT /boards/:_id/chat/rooms/:roomId/messages/:messageId
 *
 * @param {Object} req.body
 * @param {string} req.body.content - 고친 본문
 * @returns {Object} res - { message, notice }
 */
export const editBoardChatRoomMessage = async (req, res) => {
  try {
    const loaded = await loadBoardRoom(req, res);
    if (!loaded) return undefined;
    const { room } = loaded;

    const message = await ChatMessage(req.user.academyId).findById(
      req.params.messageId
    );
    if (!message) {
      return res.status(404).send({ message: __NOT_FOUND("message") });
    }
    const content = req.body?.content;
    const editError = getEditError({
      message,
      room,
      userId: req.user._id,
      content,
    });
    if (editError) {
      return res.status(editError.status).send({ message: editError.message });
    }

    message.content = content.trim();
    message.isEdited = true;
    message.editedAt = new Date();
    await message.save();

    const latest = await ChatMessage(req.user.academyId)
      .findOne({ room: room._id, threadParent: null })
      .sort({ createdAt: -1 })
      .select("_id")
      .lean();
    const lastChanged = syncLastMessageWithEdit(room, message, latest?._id);
    const noticeChanged = syncNoticeWithMessage(room, message);
    if (lastChanged || noticeChanged) await room.save();

    emitChatEvent({
      ioChat: getIoChat(),
      academyId: req.user.academyId,
      participants: room.participants,
      event: "message_edited", // 고친 사람의 다른 창(스레드·대화방)도 맞게(#2665)
      payload: {
        room: room._id,
        messageId: message._id,
        content: message.content,
        editedAt: message.editedAt,
      },
    });
    if (noticeChanged) emitNotice(req, room);

    const messageObj = message.toObject();
    messageObj.reactions = serializeReactions(messageObj.reactions);
    return res
      .status(200)
      .send({ message: messageObj, notice: room.notice || null });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: SERVER_ERROR });
  }
};

/**
 * @memberof APIs.BoardChatWorkspaceAPI
 * @function UBoardChatRoomNotice API
 * @description 메시지를 방 공지로 올린다 (방마다 하나, 새로 올리면 바뀐다). 보드 관리자·작성자만.
 * PUT /boards/:_id/chat/rooms/:roomId/notice
 *
 * @param {Object} req.body
 * @param {string} req.body.messageId
 * @returns {Object} res - { notice }
 */
export const pinBoardChatRoomNotice = async (req, res) => {
  try {
    const loaded = await loadBoardRoom(req, res);
    if (!loaded) return undefined;
    const { board, room } = loaded;
    if (!canManageBoardChatRooms(board, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const messageId = req.body?.messageId;
    if (!messageId) {
      return res.status(400).send({ message: FIELD_REQUIRED("messageId") });
    }
    const message = await ChatMessage(req.user.academyId).findById(messageId);
    if (!canPinAsNotice(message, room)) {
      return res.status(404).send({ message: __NOT_FOUND("message") });
    }

    room.notice = buildRoomNotice(message, req.user);
    await room.save();
    emitNotice(req, room);
    return res.status(200).send({ notice: room.notice });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: SERVER_ERROR });
  }
};

/**
 * @memberof APIs.BoardChatWorkspaceAPI
 * @function DBoardChatRoomNotice API
 * @description 방 공지를 내린다. 보드 관리자·작성자만.
 * DELETE /boards/:_id/chat/rooms/:roomId/notice
 * @returns {Object} res - { notice: null }
 */
export const unpinBoardChatRoomNotice = async (req, res) => {
  try {
    const loaded = await loadBoardRoom(req, res);
    if (!loaded) return undefined;
    const { board, room } = loaded;
    if (!canManageBoardChatRooms(board, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }
    if (room.notice) {
      room.notice = null;
      await room.save();
      emitNotice(req, room);
    }
    return res.status(200).send({ notice: null });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: SERVER_ERROR });
  }
};

/**
 * @memberof APIs.BoardChatWorkspaceAPI
 * @function UBoardChatRoomMute API
 * @description 이 방 알림 끄기/켜기 (나만). 끈 방은 멘션될 때만 푸시가 오고 상단바·탭 뱃지에서 빠진다.
 * PUT /boards/:_id/chat/rooms/:roomId/mute
 *
 * @param {Object} req.body
 * @param {boolean} req.body.muted
 * @returns {Object} res - { isMuted }
 */
export const setBoardChatRoomMute = async (req, res) => {
  try {
    const loaded = await loadBoardRoom(req, res);
    if (!loaded) return undefined;
    const { room } = loaded;
    if (typeof req.body?.muted !== "boolean") {
      return res.status(400).send({ message: FIELD_REQUIRED("muted") });
    }

    const participant = room.participants.find(
      (p) => p.user.toString() === req.user._id.toString()
    );
    if (!participant) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }
    participant.isMuted = req.body.muted;
    await room.save();
    return res.status(200).send({ isMuted: participant.isMuted });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: SERVER_ERROR });
  }
};

/**
 * @memberof APIs.BoardChatWorkspaceAPI
 * @function UBoardChatMessageReaction API
 * @description 메시지 이모지 반응 켜고 끄기
 * PUT /boards/:_id/chat/rooms/:roomId/messages/:messageId/reactions
 *
 * @param {Object} req.body
 * @param {string} req.body.emoji
 * @returns {Object} res - { reactions }
 */
export const toggleBoardChatRoomReaction = async (req, res) => {
  try {
    const loaded = await loadBoardRoom(req, res);
    if (!loaded) return undefined;
    const { room } = loaded;

    const message = await ChatMessage(req.user.academyId).findById(
      req.params.messageId
    );
    if (!message) {
      return res.status(404).send({ message: __NOT_FOUND("message") });
    }
    if (message.room.toString() !== room._id.toString()) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const result = await toggleMessageReaction({
      ChatMessage,
      academyId: req.user.academyId,
      message,
      user: req.user,
      emoji: req.body?.emoji,
    });
    if (result.error) {
      return res
        .status(result.error.status)
        .send({ message: result.error.message });
    }

    emitChatEvent({
      ioChat: getIoChat(),
      academyId: req.user.academyId,
      participants: room.participants,
      event: "message_reaction", // 누른 사람의 다른 창도(#2665)
      payload: {
        room: room._id,
        messageId: message._id,
        reactions: result.reactions,
      },
    });

    return res.status(200).send({ reactions: result.reactions });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: SERVER_ERROR });
  }
};
