/**
 * 보드 채팅 스레드 답글.
 * 답글은 원글과 같은 방의 메시지지만 threadParent가 있어 방 메시지 목록·안 읽음·목록 미리보기에는 들어가지 않는다.
 * 원글에는 답글 수(threadReplyCount)와 마지막 답글 시각(threadLastReplyAt)을 둔다.
 * @namespace Services.BoardChatThreads
 */
import { FIELD_INVALID, FIELD_REQUIRED, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { logger } from "../log/logger.js";
import { signUrlForView } from "../_s3/fileBucket.js";
import { serializeReactions } from "./chatMessageExtras.js";
import { findMentionedParticipants } from "./boardChatWorkspace.js";
import { sendChatWebPushes } from "./webPush.js";

/** 답글 최대 길이 (보내기·고치기와 같다) */
export const MAX_THREAD_REPLY_LENGTH = 5000;
/** 스레드 하나에서 한 번에 불러오는 답글 수 */
export const THREAD_REPLY_LIMIT = 200;

const sameId = (a, b) => a != null && b != null && String(a) === String(b);

/**
 * 방 목록 안 읽음 수 조건. 스레드 답글은 원글 아래에만 보이므로 세지 않는다.
 * @param {ObjectId|string} roomId
 * @param {ObjectId|string} userId
 * @param {Date?} lastReadAt
 */
export const roomUnreadQuery = (roomId, userId, lastReadAt) => {
  const query = { room: roomId, sender: { $ne: userId }, isDeleted: false, threadParent: null };
  if (lastReadAt) query.createdAt = { $gt: lastReadAt };
  return query;
};

/**
 * 스레드를 열 수 있는 원글인지. 그 방의 시스템 메시지가 아닌 원글(답글이 아닌)만.
 * @returns {{ status: number, message: string } | null}
 */
export const getThreadParentError = (parent, room) => {
  if (!parent) return { status: 404, message: __NOT_FOUND("message") };
  if (!sameId(parent.room, room?._id)) return { status: 403, message: PERMISSION_DENIED };
  if (parent.threadParent || parent.messageType === "system") {
    return { status: 400, message: FIELD_INVALID("messageId") };
  }
  return null;
};

/**
 * 답글을 달 수 있는지. 지운 원글에는 새 답글을 달 수 없다(이미 단 답글은 볼 수 있다).
 * @returns {{ status: number, message: string } | null}
 */
export const getThreadReplyError = ({ parent, room, content }) => {
  const parentError = getThreadParentError(parent, room);
  if (parentError) return parentError;
  if (parent.isDeleted) return { status: 403, message: PERMISSION_DENIED };
  if (typeof content !== "string" || !content.trim()) {
    return { status: 400, message: FIELD_REQUIRED("content") };
  }
  if (content.length > MAX_THREAD_REPLY_LENGTH) {
    return { status: 400, message: FIELD_INVALID("content") };
  }
  return null;
};

/** 새 답글 문서 */
export const buildThreadReplyData = ({ room, parent, user, content, now = new Date() }) => ({
  room: room._id,
  threadParent: parent._id,
  sender: user._id,
  senderId: user.userId,
  senderName: user.userName,
  senderProfile: user.profile,
  content: content.trim(),
  messageType: "text",
  readBy: [{ user: user._id, readAt: now }],
});

/** 원글 스레드 표시에 사진을 보여 줄 답글 단 사람 수 */
export const MAX_THREAD_REPLIERS = 3;

/**
 * 답글 단 사람 목록(최근 순)에 이번 답글 쓴 사람을 맨 앞으로 넣는다. 겹치면 앞으로 옮긴다.
 * @param {Array<ObjectId|string>?} repliers - 지금 원글의 threadRepliers
 * @param {ObjectId|string} senderId
 */
export const nextThreadRepliers = (repliers, senderId) =>
  [senderId, ...(repliers || []).filter((id) => !sameId(id, senderId))].slice(
    0,
    MAX_THREAD_REPLIERS
  );

/** 응답용 메시지: 지운 메시지는 본문·첨부를 가리고, 첨부는 볼 수 있는 주소로 바꾼다 */
export const serializeThreadMessage = (doc) => {
  const msg = doc?.toObject ? doc.toObject() : { ...doc };
  msg.reactions = serializeReactions(msg.reactions);
  if (msg.isDeleted) {
    msg.content = "삭제된 메시지입니다";
    msg.messageType = "text";
    delete msg.attachment;
  } else if (msg.attachment?.key) {
    msg.attachment = { ...msg.attachment, url: signUrlForView(msg.attachment.key, 3600) };
  }
  return msg;
};

/**
 * 스레드 답글 알림 받는 사람: 원글을 쓴 사람과 앞서 답글을 단 사람 (보낸 사람 빼고, 방에 남아 있는 사람만).
 * @param {Object} room
 * @param {Array<ObjectId|string>} involvedUserIds - 원글 작성자 + 앞선 답글 작성자
 * @param {ObjectId|string} senderId
 */
export const threadFollowers = (room, involvedUserIds, senderId) => {
  const involved = new Set((involvedUserIds || []).map(String));
  return (room?.participants || []).filter(
    (p) => involved.has(String(p.user)) && !sameId(p.user, senderId)
  );
};

const roomLabelOf = (board, room) =>
  room.isGeneral ? board.name || "보드 채팅" : `${board.name || "보드"} · ${room.name || "팀방"}`;

/**
 * 답글 푸시. 멘션된 사람에게는 "언급", 스레드에 참여한 사람에게는 "스레드 답글" 제목으로 보낸다.
 * 이 방 알림을 끈 사람은 멘션될 때만 받는다. 나머지 방 사람에게는 보내지 않는다.
 */
export const sendThreadReplyPushes = ({ academyId, board, room, sender, followers, content }) => {
  const mentioned = findMentionedParticipants(content, room.participants, sender._id);
  const mentionedIds = new Set(mentioned.map((p) => String(p.user)));
  const label = roomLabelOf(board, room);
  const groups = [
    { title: `${sender.userName}님이 회원님을 언급했어요 · ${label}`, list: mentioned },
    {
      title: `${sender.userName}님의 스레드 답글 · ${label}`,
      list: (followers || []).filter((p) => !mentionedIds.has(String(p.user)) && p.isMuted !== true),
    },
  ];
  for (const { title, list } of groups) {
    if (list.length === 0) continue;
    sendChatWebPushes({
      academyId,
      recipients: list.map((p) => ({ user: p.user, userId: p.userId })),
      title,
      body: String(content).substring(0, 100),
      roomId: String(room._id),
      boardId: String(board._id),
      schoolId: board.schoolId ? String(board.schoolId) : undefined,
    }).catch((err) => {
      logger.warn(`Board chat thread Web Push failed: ${err.message}`);
    });
  }
};

/**
 * 답글을 지운 뒤 원글의 답글 수를 남은 답글로 다시 센다(#2665: 달 때만 늘리고 지울 때 줄이지 않아 「답글 1개」가 남았다).
 * 지운 사람의 화면(대화방 목록)도 맞도록 방 사람 모두에게 thread_count를 보낸다.
 * @returns {Promise<number|null>} 새 답글 수, 답글이 아니면 null
 */
export const recountThreadAfterDelete = async ({ Messages, emit, room, message }) => {
  if (!message?.threadParent) return null;
  const threadReplyCount = await Messages.countDocuments({ threadParent: message.threadParent, isDeleted: { $ne: true } });
  await Messages.updateOne({ _id: message.threadParent }, { $set: { threadReplyCount } });
  emit({ participants: room.participants, event: "thread_count", payload: { room: room._id, parentId: message.threadParent, threadReplyCount } });
  return threadReplyCount;
};
