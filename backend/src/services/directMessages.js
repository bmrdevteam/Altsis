/**
 * 채팅 메시지 전달과 1:1 메시지 보내기.
 * - deliverChatMessage: 메시지를 만든 뒤의 공통 처리(1:1 알림 이벤트, 방의 마지막 메시지, 소켓, 웹 푸시).
 *   채팅 화면(controllers/chats.js)과 Alter의 1:1 메시지 도구가 같이 쓴다.
 * - sendDirectText: 두 사람의 1:1 방을 찾거나 만들고 글 메시지를 보낸다.
 */

import { logger } from "../log/logger.js";
import { emitDomainEvent } from "../events/domainEvents.js";
import { ChatMessage, ChatRoom } from "../models/index.js";
import { getChatIo } from "../utils/chatIoRef.js";
import { sendChatWebPushes } from "./webPush.js";
import { chromeText } from "../notices/chrome.js";

export const DIRECT_TEXT_LIMIT = 1000;

/** 계정을 방 참가자 한 줄로. */
export const participantOf = (person) => ({
  user: person._id,
  userId: person.userId,
  userName: person.userName,
  profile: person.profile,
  joinedAt: new Date(),
});

/**
 * @param {{ academyId: string, room: object, sender: object, message: object, messageObj?: object, lastMessageContent: string }} input
 */
export const deliverChatMessage = async ({ academyId, room, sender, message, messageObj, lastMessageContent }) => {
  const senderId = String(sender._id);
  const others = room.participants.filter((person) => String(person.user) !== senderId);

  if (room.type === "direct") {
    emitDomainEvent("dm_received", {
      academyId,
      entityType: "chatMessage",
      entityId: String(message._id),
      actorUserId: senderId,
      senderUserId: senderId,
      title: "1:1 메시지",
      recipientUserIds: others.map((person) => String(person.user)),
    });
  }

  room.lastMessage = {
    content: lastMessageContent,
    sender: sender._id,
    senderName: sender.userName,
    sentAt: new Date(),
  };
  await room.save();

  const payload = messageObj || message.toObject();
  const ioChat = getChatIo();
  if (ioChat) {
    for (const person of others) {
      ioChat.to(`chat:${academyId}:${person.userId}`).emit("new_message", {
        room: room._id,
        roomType: room.type,
        message: payload,
      });
    }
  }

  // 잠금화면 웹 푸시(설정을 켠 수신자). 응답이 늦지 않게 기다리지 않는다.
  if (others.length > 0) {
    // 이름이 없을 때의 기본 낱말은 받는 사람 언어로(이름이 있으면 언어를 읽지 않는다).
    const named = room.type === "direct" ? sender.userName : room.name || sender.userName;
    const title =
      named || ((locale) => chromeText(locale, room.type === "direct" ? "push.chatTitle" : "push.groupChat"));
    sendChatWebPushes({
      academyId,
      recipients: others.map((person) => ({ user: person.user, userId: person.userId })),
      title,
      body: lastMessageContent,
      roomId: String(room._id),
    }).catch((err) => {
      logger.warn(`Chat Web Push failed: ${err.message}`);
    });
  }
  return payload;
};

/** 두 사람의 활성 1:1 방. 없으면 null. */
export const findDirectRoom = async ({ academyId, userIds }) => {
  const room = await ChatRoom(academyId).findOne({
    type: "direct",
    "participants.user": { $all: userIds },
    isActive: true,
  });
  return room && room.participants.length === 2 ? room : null;
};

export const createDirectRoom = ({ academyId, sender, recipient }) =>
  ChatRoom(academyId).create({
    type: "direct",
    creator: sender._id,
    creatorId: sender.userId,
    creatorName: sender.userName,
    participants: [participantOf(sender), participantOf(recipient)],
  });

/** 두 사람의 활성 1:1 방. 없으면 만든다. */
export const findOrCreateDirectRoom = async ({ academyId, sender, recipient }) =>
  (await findDirectRoom({ academyId, userIds: [sender._id, recipient._id] })) ||
  createDirectRoom({ academyId, sender, recipient });

/**
 * @param {{ academyId: string, sender: object, recipient: object, content: string }} input
 * @returns {Promise<{ roomId: string, messageId: string }>}
 */
export const sendDirectText = async ({ academyId, sender, recipient, content }) => {
  const text = String(content || "").trim().slice(0, DIRECT_TEXT_LIMIT);
  if (!text) throw new Error("content required");
  if (String(sender._id) === String(recipient._id)) throw new Error("self message");
  const room = await findOrCreateDirectRoom({ academyId, sender, recipient });
  const message = await ChatMessage(academyId).create({
    room: room._id,
    sender: sender._id,
    senderId: sender.userId,
    senderName: sender.userName,
    senderProfile: sender.profile,
    content: text,
    messageType: "text",
    readBy: [{ user: sender._id, readAt: new Date() }],
  });
  await deliverChatMessage({
    academyId,
    room,
    sender,
    message,
    lastMessageContent: text.substring(0, 100),
  });
  return { roomId: String(room._id), messageId: String(message._id) };
};
