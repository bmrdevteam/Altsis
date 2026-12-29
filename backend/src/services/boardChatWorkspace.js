/**
 * 보드 채팅 워크스페이스 기능: 방 안 메시지 찾기, @멘션, 방별 알림 끄기.
 * @namespace Services.BoardChatWorkspace
 */
import { logger } from "../log/logger.js";
import { sendChatWebPushes } from "./webPush.js";
import { boardChatPushTitles } from "../notices/boardChatPush.js";

const MAX_QUERY_LENGTH = 50;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * 방 메시지 조회 조건. q가 있으면 지워지지 않은 글 메시지에서 그 말을 찾는다.
 * 스레드 답글은 원글 아래 스레드에서만 보이므로 뺀다.
 */
export const buildRoomMessageQuery = (roomId, { before, q } = {}) => {
  const text = typeof q === "string" ? q.trim().slice(0, MAX_QUERY_LENGTH) : "";
  // 방 목록은 스레드 답글을 빼지만, 찾기는 스레드 답글도 찾는다(#2588). 화면은 찾은 답글의 스레드를 연다.
  const query = text ? { room: roomId } : { room: roomId, threadParent: null };
  if (before) query.createdAt = { $lt: new Date(before) };
  if (text) {
    query.content = { $regex: escapeRegex(text), $options: "i" };
    query.isDeleted = { $ne: true };
    query.messageType = "text";
  }
  return query;
};

const MENTION_END = /[\s.,!?)\]}:;~]/;
const HONORIFIC = "님";

/** "@이름" 다음이 끝·공백·문장부호·호칭일 때만 멘션으로 본다 (이름이 겹치는 사람 구분) */
export const mentionsName = (content, name) => {
  if (!content || !name) return false;
  const token = `@${name}`;
  for (let i = content.indexOf(token); i !== -1; i = content.indexOf(token, i + 1)) {
    const rest = content.slice(i + token.length);
    if (!rest || MENTION_END.test(rest[0]) || rest.startsWith(HONORIFIC)) return true;
  }
  return false;
};

/** 메시지 본문에서 멘션된 참여자 (보낸 사람 제외) */
export const findMentionedParticipants = (content, participants, senderId) =>
  (participants || []).filter(
    (p) =>
      String(p.user) !== String(senderId) && mentionsName(content, p.userName)
  );

/** 그 사람이 이 방 알림을 껐는지 */
export const isRoomMutedFor = (room, userId) =>
  !!userId &&
  (room?.participants || []).some(
    (p) => String(p.user) === String(userId) && p.isMuted === true
  );

/**
 * 응답용 방: 내 알림 끔 여부만 room.isMuted로 두고, 다른 사람의 알림 끔 여부는 지운다.
 * @param {Object} roomObj - plain object
 * @param {string|ObjectId} userId
 */
export const toMyRoomView = (roomObj, userId) => {
  const isMuted = isRoomMutedFor(roomObj, userId);
  const participants = (roomObj.participants || []).map((p) => {
    const rest = { ...p };
    delete rest.isMuted;
    return rest;
  });
  return { ...roomObj, participants, isMuted };
};

/**
 * 보드 채팅 푸시. 멘션된 사람에게는 "언급" 제목으로 따로 보낸다.
 * 이 방 알림을 끈 사람(recipient.isMuted)은 멘션될 때만 받는다.
 * 제목의 고정 문구는 받는 사람의 언어로 나간다(notices/boardChatPush.js).
 */
export const sendBoardChatPushes = ({
  academyId,
  board,
  room,
  sender,
  recipients,
  content,
  body,
}) => {
  if (!recipients?.length) return;
  const titles = boardChatPushTitles(board, room, sender);
  const mentioned = new Set(
    findMentionedParticipants(content, room.participants, sender._id).map(
      (p) => String(p.user)
    )
  );
  const groups = [
    {
      title: titles.mention,
      list: recipients.filter((r) => mentioned.has(String(r.user))),
    },
    {
      title: titles.room,
      list: recipients.filter(
        (r) => !mentioned.has(String(r.user)) && !r.isMuted
      ),
    },
  ];
  for (const { title, list } of groups) {
    if (list.length === 0) continue;
    sendChatWebPushes({
      academyId,
      recipients: list,
      title,
      body,
      roomId: String(room._id),
      boardId: String(board._id),
      schoolId: board.schoolId ? String(board.schoolId) : undefined,
    }).catch((err) => {
      logger.warn(`Board chat Web Push failed: ${err.message}`);
    });
  }
};
