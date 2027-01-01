/**
 * 보드 채팅 메시지 수정과 방 공지 고정.
 * @namespace Services.BoardChatMessageEdit
 */
import { FIELD_INVALID, FIELD_REQUIRED, PERMISSION_DENIED } from "../messages/index.js";
import { emitChatEvent } from "./chatMessageExtras.js";
import { lastMessagePreview, withoutQuote } from "./chatPreview.js";

/** 고친 본문 최대 길이 (보내기와 같은 말풍선에 들어가는 정도) */
export const MAX_EDIT_LENGTH = 5000;
/** 공지 띠에 남기는 본문 길이 */
const NOTICE_CONTENT_LENGTH = 300;

const sameId = (a, b) => a != null && b != null && String(a) === String(b);

/**
 * 메시지를 고칠 수 있는지. 내 글 메시지만, 지운 메시지·사진·파일·시스템 메시지는 안 된다.
 * @returns {{ status: number, message: string } | null}
 */
export const getEditError = ({ message, room, userId, content }) => {
  if (!message || !sameId(message.room, room?._id)) {
    return { status: 403, message: PERMISSION_DENIED };
  }
  if (!sameId(message.sender, userId)) {
    return { status: 403, message: PERMISSION_DENIED };
  }
  if (message.isDeleted || message.messageType !== "text") {
    return { status: 403, message: PERMISSION_DENIED };
  }
  if (typeof content !== "string" || !content.trim()) {
    return { status: 400, message: FIELD_REQUIRED("content") };
  }
  if (content.length > MAX_EDIT_LENGTH) {
    return { status: 400, message: FIELD_INVALID("content") };
  }
  return null;
};

/** 공지 띠에 쓸 본문 */
export const messagePreview = (message) => {
  if (message.messageType === "image") return "[이미지]";
  if (message.messageType === "file") {
    return `[파일] ${message.attachment?.fileName || ""}`.trim();
  }
  return withoutQuote(message.content).slice(0, NOTICE_CONTENT_LENGTH);
};

/**
 * 공지로 올릴 수 있는 메시지인지 (그 방의 지우지 않은 일반 메시지, 스레드 답글 빼고)
 */
export const canPinAsNotice = (message, room) =>
  !!message &&
  !message.threadParent &&
  sameId(message.room, room?._id) &&
  !message.isDeleted &&
  message.messageType !== "system";

/** 방 공지 값 */
export const buildRoomNotice = (message, user, now = new Date()) => ({
  message: message._id,
  content: messagePreview(message),
  messageType: message.messageType,
  senderName: message.senderName,
  sentAt: message.createdAt,
  pinnedBy: user._id,
  pinnedByName: user.userName,
  pinnedAt: now,
});

/**
 * 원본 메시지가 바뀌면 공지도 맞춘다. 지웠으면 공지를 내린다.
 * @returns {boolean} 공지가 바뀌었는지
 */
export const syncNoticeWithMessage = (room, message) => {
  if (!room?.notice || !sameId(room.notice.message, message?._id)) return false;
  if (message.isDeleted) {
    room.notice = null;
    return true;
  }
  const content = messagePreview(message);
  if (room.notice.content === content) return false;
  room.notice.content = content;
  return true;
};

/**
 * 고친 메시지가 방의 마지막 메시지면 목록 미리보기도 고친 본문으로 바꾼다.
 * (lastMessage.sentAt은 메시지를 만든 뒤에 찍혀 시각으로는 맞출 수 없어 최신 메시지 id로 본다)
 * @param {Object} room
 * @param {Object} message - 고친 메시지
 * @param {string|ObjectId|null} latestMessageId - 그 방에서 가장 최근 메시지 id
 * @returns {boolean} 바뀌었는지
 */
export const syncLastMessageWithEdit = (room, message, latestMessageId) => {
  if (!room?.lastMessage || !sameId(message?._id, latestMessageId)) return false;
  room.lastMessage.content = lastMessagePreview(message);
  return true;
};

/**
 * 공지로 올린 메시지를 지웠으면 공지를 내리고 방 사람 모두에게 알린다.
 * @returns {Promise<boolean>} 공지를 내렸으면 true
 */
export const dropNoticeOfDeletedMessage = async ({ ioChat, academyId, room, message }) => {
  if (!syncNoticeWithMessage(room, message)) return false;
  await room.save();
  emitChatEvent({
    ioChat,
    academyId,
    participants: room.participants,
    event: "room_notice",
    payload: { room: room._id, notice: null },
  });
  return true;
};

/**
 * 지운 글이 방의 마지막 글이면 목록 미리보기를 「삭제된 메시지」로(#2704). 예전에는 글의 createdAt과 lastMessage.sentAt을 견줬는데
 * sentAt은 글을 만든 뒤에 찍혀 늘 조금 늦어 맞는 일이 없었다. 고치기(syncLastMessageWithEdit)처럼 마지막 글의 id로 견준다.
 * 1:1 메신저(chats.js)와 보드 채팅(boardChats.js)이 함께 쓴다. 스레드 답글은 미리보기가 아니다.
 * @returns {Promise<boolean>} 바꿨으면 true
 */
export const syncLastMessageWithDelete = async ({ Messages, room, message }) => {
  if (!room?.lastMessage || message?.threadParent) return false;
  const latest = await Messages.findOne({ room: room._id, threadParent: null }).sort({ createdAt: -1, _id: -1 }).select("_id").lean();
  if (!sameId(message?._id, latest?._id)) return false;
  room.lastMessage.content = "삭제된 메시지";
  await room.save();
  return true;
};
