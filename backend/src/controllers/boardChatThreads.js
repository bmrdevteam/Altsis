/**
 * BoardChatThreadAPI namespace
 * @namespace APIs.BoardChatThreadAPI
 *
 * @description 보드 채팅 스레드 답글: 원글 아래 답글 보기와 달기.
 * 답글 고치기·지우기·반응은 방 메시지 API를 그대로 쓴다(답글도 그 방의 메시지다).
 */
import { logger } from "../log/logger.js";
import { ChatMessage } from "../models/index.js";
import {
  THREAD_REPLY_LIMIT,
  buildThreadReplyData,
  getThreadParentError,
  getThreadReplyError,
  nextThreadRepliers,
  sendThreadReplyPushes,
  serializeThreadMessage,
  threadFollowers,
} from "../services/boardChatThreads.js";
import { emitChatEvent } from "../services/chatMessageExtras.js";
import { getIoChat } from "../utils/webSocket.js";
import { getBoardAndVerifyMember, getVerifiedRoom } from "./boardChats.js";

const SERVER_ERROR = "서버 오류가 발생했습니다.";

/** 보드 멤버 + 방 참여자 + 원글 확인. 실패하면 응답을 보내고 null */
const loadThread = async (req, res) => {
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
  const parent = await ChatMessage(req.user.academyId).findById(req.params.messageId);
  const parentError = getThreadParentError(parent, room);
  if (parentError) {
    res.status(parentError.status).send({ message: parentError.message });
    return null;
  }
  return { board, room, parent };
};

/**
 * @memberof APIs.BoardChatThreadAPI
 * @function RBoardChatThread API
 * @description 원글과 스레드 답글(오래된 순, 최대 200개)
 * GET /boards/:_id/chat/rooms/:roomId/messages/:messageId/thread
 * @returns {Object} res - { parent, replies }
 */
export const getBoardChatThread = async (req, res) => {
  try {
    const loaded = await loadThread(req, res);
    if (!loaded) return undefined;
    const replies = await ChatMessage(req.user.academyId)
      .find({ threadParent: loaded.parent._id })
      .sort({ createdAt: 1 })
      .limit(THREAD_REPLY_LIMIT);
    return res.status(200).send({
      parent: serializeThreadMessage(req.user.academyId, loaded.parent),
      replies: replies.map((reply) => serializeThreadMessage(req.user.academyId, reply)),
    });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: SERVER_ERROR });
  }
};

/**
 * @memberof APIs.BoardChatThreadAPI
 * @function CBoardChatThreadReply API
 * @description 스레드에 글 답글 달기. 방 사람에게 thread_reply로 알리고,
 * 원글 작성자·앞선 답글 작성자·멘션된 사람에게 푸시를 보낸다. 방 목록 미리보기·안 읽음은 바뀌지 않는다.
 * POST /boards/:_id/chat/rooms/:roomId/messages/:messageId/thread
 *
 * @param {Object} req.body
 * @param {string} req.body.content
 * @returns {Object} res - { message, threadReplyCount, threadLastReplyAt, threadRepliers }
 */
export const sendBoardChatThreadReply = async (req, res) => {
  try {
    const loaded = await loadThread(req, res);
    if (!loaded) return undefined;
    const { board, room, parent } = loaded;
    const content = req.body?.content;
    const replyError = getThreadReplyError({ parent, room, content });
    if (replyError) {
      return res.status(replyError.status).send({ message: replyError.message });
    }

    const Messages = ChatMessage(req.user.academyId);
    const priorSenders = await Messages.distinct("sender", { threadParent: parent._id });
    const reply = await Messages.create(
      buildThreadReplyData({ room, parent, user: req.user, content })
    );
    const updated = await Messages.findByIdAndUpdate(
      parent._id,
      {
        $inc: { threadReplyCount: 1 },
        $set: {
          threadLastReplyAt: reply.createdAt,
          threadRepliers: nextThreadRepliers(parent.threadRepliers, req.user._id),
        },
      },
      { new: true }
    ).select("threadReplyCount threadLastReplyAt threadRepliers");

    const message = serializeThreadMessage(req.user.academyId, reply);
    const threadReplyCount = updated?.threadReplyCount ?? 1;
    const threadLastReplyAt = updated?.threadLastReplyAt ?? reply.createdAt;
    const threadRepliers = (updated?.threadRepliers || [req.user._id]).map(String);
    emitChatEvent({
      ioChat: getIoChat(),
      academyId: req.user.academyId,
      participants: room.participants,
      exceptUserId: req.user._id,
      event: "thread_reply",
      payload: {
        room: room._id,
        boardId: board._id,
        parentId: parent._id,
        message,
        threadReplyCount,
        threadLastReplyAt,
        threadRepliers,
      },
    });
    sendThreadReplyPushes({
      academyId: req.user.academyId,
      board,
      room,
      sender: req.user,
      followers: threadFollowers(room, [parent.sender, ...priorSenders], req.user._id),
      content: message.content,
    });

    return res
      .status(200)
      .send({ message, threadReplyCount, threadLastReplyAt, threadRepliers });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: SERVER_ERROR });
  }
};
