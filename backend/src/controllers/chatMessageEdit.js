/**
 * ChatMessageEditAPI namespace
 * @namespace APIs.ChatMessageEditAPI
 *
 * @description DM·그룹 채팅 내 글 메시지 고치기. 보드 채팅과 같은 규칙(내 글 메시지만, 지운·사진·파일·시스템 메시지는 안 됨)을 쓴다.
 */
import { logger } from "../log/logger.js";
import { ChatMessage, ChatRoom } from "../models/index.js";
import { getEditError, syncLastMessageWithEdit } from "../services/boardChatMessageEdit.js";
import { emitChatEvent, serializeReactions } from "../services/chatMessageExtras.js";
import { getIoChat } from "../utils/webSocket.js";
import { PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { fail } from "../messages/sentences.js";

/**
 * @memberof APIs.ChatMessageEditAPI
 * @function UChatMessage API
 * @description 내 글 메시지 고치기. 고친 메시지에는 "수정됨"이 붙고, 방의 마지막 메시지면 목록 미리보기도 바뀐다.
 * PUT /chats/rooms/:roomId/messages/:messageId
 *
 * @param {Object} req.body
 * @param {string} req.body.content - 고친 본문
 * @returns {Object} res - { message }
 */
export const editChatMessage = async (req, res) => {
  try {
    const room = await ChatRoom(req.user.academyId).findById(req.params.roomId);
    if (!room) {
      return res.status(404).send({ message: __NOT_FOUND("room") });
    }
    const isParticipant = room.participants.some(
      (p) => p.user.toString() === req.user._id.toString()
    );
    if (!isParticipant) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const message = await ChatMessage(req.user.academyId).findById(req.params.messageId);
    if (!message) {
      return res.status(404).send({ message: __NOT_FOUND("message") });
    }
    const content = req.body?.content;
    const editError = getEditError({ message, room, userId: req.user._id, content });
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
    if (syncLastMessageWithEdit(room, message, latest?._id)) await room.save();

    emitChatEvent({
      ioChat: getIoChat(),
      academyId: req.user.academyId,
      participants: room.participants,
      exceptUserId: req.user._id,
      event: "message_edited",
      payload: {
        room: room._id,
        messageId: message._id,
        content: message.content,
        editedAt: message.editedAt,
      },
    });

    const messageObj = message.toObject();
    messageObj.reactions = serializeReactions(messageObj.reactions);
    return res.status(200).send({ message: messageObj });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
