/**
 * ChatRoom namespace
 * @namespace Models.ChatRoom
 * @version 1.0.0
 *
 * @description 채팅방
 * | Indexes                   | Properties  |
 * | :-----                    | ----------  |
 * | _id                       | UNIQUE      |
 * | participants.user_1       |             |
 */
import mongoose from "mongoose";

import { conn } from "../_database/mongodb/index.js";

/**
 * @memberof Models.ChatRoom
 * @typedef TChatParticipant
 *
 * @prop {ObjectId} user - ObjectId of user
 * @prop {string} userId
 * @prop {string} userName
 * @prop {string?} profile - profile image URL
 * @prop {Date} joinedAt - when user joined the room
 * @prop {Date?} lastReadAt - last time user read messages
 * @prop {boolean} isMuted=false - 이 방 알림 끔 (멘션은 그대로 알림). 응답에서는 본인 것만 room.isMuted로 보낸다
 */
const chatParticipantSchema = mongoose.Schema(
  {
    user: { type: mongoose.Types.ObjectId, required: true },
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    profile: String,
    joinedAt: { type: Date, default: Date.now },
    lastReadAt: Date,
    isPinned: { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false },
    isMuted: { type: Boolean, default: false },
  },
  { _id: false }
);

/**
 * @memberof Models.ChatRoom
 * @typedef TChatRoomNotice
 *
 * @description 방 위에 고정한 공지 (방마다 하나). 원본 메시지를 고치면 같이 고치고, 지우면 내린다.
 * @prop {ObjectId} message - 고정한 메시지
 * @prop {string} content - 메시지 본문 (원본과 같이 갱신)
 * @prop {string} messageType
 * @prop {string} senderName - 원본 메시지를 보낸 사람
 * @prop {Date} sentAt - 원본 메시지를 보낸 때
 * @prop {ObjectId} pinnedBy
 * @prop {string} pinnedByName
 * @prop {Date} pinnedAt
 */
const noticeSchema = mongoose.Schema(
  {
    message: { type: mongoose.Types.ObjectId, required: true },
    content: String,
    messageType: String,
    senderName: String,
    sentAt: Date,
    pinnedBy: mongoose.Types.ObjectId,
    pinnedByName: String,
    pinnedAt: Date,
  },
  { _id: false }
);

/**
 * @memberof Models.ChatRoom
 * @typedef TLastMessage
 *
 * @prop {string} content - truncated message content
 * @prop {ObjectId} sender - ObjectId of sender
 * @prop {string} senderName
 * @prop {Date} sentAt
 */
const lastMessageSchema = mongoose.Schema(
  {
    content: String,
    sender: mongoose.Types.ObjectId,
    senderName: String,
    sentAt: Date,
  },
  { _id: false }
);

/**
 * @memberof Models.ChatRoom
 * @typedef TChatRoomSettings
 *
 * @prop {boolean} allowInvites=true - whether non-creators can invite users
 * @prop {boolean} allowChat=true - whether non-creators can send messages
 */
const chatRoomSettingsSchema = mongoose.Schema(
  {
    allowInvites: { type: Boolean, default: true },
    allowChat: { type: Boolean, default: true },
  },
  { _id: false }
);

/**
 * @memberof Models.ChatRoom
 * @typedef TChatRoom
 *
 * @prop {ObjectId} _id
 * @prop {"direct"|"group"|"board"} type - room type
 * @prop {string?} name - room name (for group/board chats)
 * @prop {ObjectId?} creator - ObjectId of room creator
 * @prop {string?} creatorId
 * @prop {string?} creatorName
 * @prop {ObjectId?} board - 연결된 보드 (type: "board"일 때만 사용)
 * @prop {boolean?} isGeneral - 보드 전체 채팅 여부 (보드당 활성 1개)
 * @prop {boolean?} isPrivate - 초대제 팀방 여부 (!isGeneral 팀방은 true)
 * @prop {string?} description - 팀방 설명
 * @prop {TChatParticipant[]} participants - room participants
 * @prop {TLastMessage?} lastMessage - last message preview
 * @prop {boolean} isActive=true - whether room is active
 * @prop {TChatRoomSettings?} settings - room permission settings
 * @prop {TChatRoomNotice?} notice - 방 위에 고정한 공지
 */
const chatRoomSchema = mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["direct", "group", "board"],
      required: true,
    },
    name: String,
    description: String,
    isGeneral: { type: Boolean, default: false },
    isPrivate: { type: Boolean, default: false },
    creator: mongoose.Types.ObjectId,
    board: {
      type: mongoose.Types.ObjectId,
      default: null,
    },
    creatorId: String,
    creatorName: String,
    participants: [chatParticipantSchema],
    lastMessage: lastMessageSchema,
    isActive: { type: Boolean, default: true },
    settings: chatRoomSettingsSchema,
    notice: { type: noticeSchema, default: null },
  },
  { timestamps: true }
);

// Index for efficient querying by participant
chatRoomSchema.index({ "participants.user": 1 });
// Index for board chat room lookup
chatRoomSchema.index({ board: 1, isActive: 1 });
// 보드당 활성 전체 채팅은 하나
chatRoomSchema.index(
  { board: 1 },
  {
    unique: true,
    partialFilterExpression: {
      type: "board",
      isGeneral: true,
      isActive: true,
    },
  }
);

/**
 * 참여자가 바뀌면 알려 줄 곳(웹소켓이 등록한다). 모델은 소켓을 모른다.
 * 저장(save) 경로만 본다. 참여자를 updateMany로 바꾸는 경로는 없다.
 */
let membershipListener = null;
export const setChatRoomMembershipListener = (fn) => {
  membershipListener = typeof fn === "function" ? fn : null;
};

const memberIds = (doc) =>
  doc.isActive === false ? [] : (doc.participants || []).map((p) => String(p?.userId || "")).filter(Boolean);

chatRoomSchema.post("init", function rememberMembers() {
  this.$locals.memberIds = memberIds(this);
});

chatRoomSchema.post("save", function announceMembers(doc) {
  const before = doc.$locals.memberIds || [];
  doc.$locals.memberIds = memberIds(doc);
  if (!membershipListener) return;
  const academyId = Object.keys(conn).find((key) => conn[key] === doc.constructor.db);
  if (!academyId) return;
  try {
    membershipListener({ academyId, roomId: String(doc._id), before, room: doc });
  } catch {
    // 알림 실패가 저장을 막지 않는다.
  }
});

export const ChatRoom = (dbName) => {
  return conn[dbName].model("ChatRoom", chatRoomSchema);
};
