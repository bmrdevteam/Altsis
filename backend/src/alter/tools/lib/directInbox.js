/**
 * 사용자 본인의 1:1 대화에서 메시지를 찾는다(read_direct_messages). 읽기만 한다: 읽음 표시(lastReadAt·readBy)를 바꾸지 않는다.
 * 볼 수 있는 범위는 채팅 화면과 같다: 본인이 참여자인 활성 1:1 방, 지운 메시지는 빼고. 단체방과 보드 채팅은 보지 않는다.
 */
import { ChatMessage, ChatRoom } from "../../../models/index.js";
import { pickPerson } from "./directRecipients.js";

const DAY_MS = 24 * 60 * 60 * 1000;
export const MESSAGE_CAP = 40;

const idText = (value) => String(value?._id || value || "");
const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** @returns {Promise<Array<{ id: string, other: object, lastReadAt?: Date, archived: boolean }>>} 본인의 1:1 방, 최근 대화 먼저 */
export const loadDirectRooms = async (ctx) => {
  const me = idText(ctx.user?._id);
  if (!me) return [];
  const rooms = await ChatRoom(ctx.academyId)
    .find({ type: "direct", isActive: true, "participants.user": ctx.user._id })
    .sort({ "lastMessage.sentAt": -1 })
    .select("participants lastMessage")
    .lean();
  return rooms.flatMap((room) => {
    const mine = (room.participants || []).find((one) => idText(one.user) === me);
    const other = (room.participants || []).find((one) => idText(one.user) !== me);
    if (!mine || !other) return [];
    return [{ id: room._id, other, lastReadAt: mine.lastReadAt, archived: mine.isArchived === true }];
  });
};

/** 말한 이름(「김하나」·「김하나 선생님」)이나 아이디에 맞는 대화 상대. */
export const pickOther = (rooms, name) => {
  const people = new Map(rooms.map((room) => [idText(room.other.user), room.other]));
  const rows = [...people.values()].filter((one) => one.userId === name || String(one.userName).includes(name) || name.includes(one.userName));
  return rows.length ? pickPerson(rows, name) : { candidates: [] };
};

/** 방마다의 조건. 안 읽은 것은 채팅 목록과 같은 셈: 마지막으로 연 뒤 상대가 보낸 글(보관한 방은 뺀다). */
const roomFilter = (ctx, rooms, unread) =>
  unread
    ? { $or: rooms.map((room) => ({ room: room.id, sender: { $ne: ctx.user._id }, ...(room.lastReadAt ? { createdAt: { $gt: room.lastReadAt } } : {}) })) }
    : { room: { $in: rooms.map((room) => room.id) } };

/** @returns {Promise<{ total: number, rows: object[] }>} 조건에 맞는 메시지 수와 가장 최근 것(오래된 것부터) */
export const findDirectMessages = async (ctx, rooms, { query, unread, days, now = new Date() } = {}) => {
  const open = unread ? rooms.filter((room) => !room.archived) : rooms;
  if (!open.length) return { total: 0, rows: [] };
  const filter = {
    $and: [
      roomFilter(ctx, open, unread),
      { isDeleted: { $ne: true } },
      ...(query ? [{ $or: [{ content: new RegExp(escapeRegex(query), "i") }, { "attachment.fileName": new RegExp(escapeRegex(query), "i") }] }] : []),
      ...(days > 0 ? [{ createdAt: { $gte: new Date(now.getTime() - days * DAY_MS) } }] : []),
    ],
  };
  const [total, rows] = await Promise.all([
    ChatMessage(ctx.academyId).countDocuments(filter),
    ChatMessage(ctx.academyId)
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(MESSAGE_CAP)
      .select("room sender senderName content messageType attachment.fileName createdAt")
      .lean(),
  ]);
  return { total, rows: rows.reverse() };
};

/** 메시지를 읽는 두 함수. 측정은 지어낸 대화로 바꿔 넣는다(eval/live/worlds/directMessages.js). */
export const directReadsOf = (ctx) => ctx?.deps?.directReads || { loadDirectRooms, findDirectMessages };
