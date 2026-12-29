/**
 * Notification namespace
 * @namespace Models.Notification
 * @version 2.0.0
 *
 * @description 알림
 * | Indexes            | Properties  |
 * | :-----             | ----------  |
 * | _id                | UNIQUE      |
 * | user_1_created_-1  | COMPOUND   |
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const userSchema = mongoose.Schema(
  {
    user: { type: mongoose.Types.ObjectId, required: true },
    userId: {
      type: String,
      required: true,
    },
    userName: {
      type: String,
      required: true,
    },
  },
  { _id: false }
);

/**
 * @memberof Models.Notification
 * @typedef TRelatedEntity
 *
 * @prop {string} type - 관련 엔티티 타입 ("enrollment"|"syllabus"|"calendarEvent"|"post")
 * @prop {ObjectId} id - 관련 엔티티 ID
 */
const relatedEntitySchema = mongoose.Schema(
  {
    type: {
      type: String,
      enum: [
        "enrollment",
        "syllabus",
        "calendarEvent",
        "post",
        "reminder",
        "board",
        "altSheetRow",
        "altForm",
        "alterConversation",
        "docRequest",
        "docIssue",
      ],
    },
    id: mongoose.Types.ObjectId,
  },
  { _id: false }
);

/** 알림 글 한 칸의 사전 키와 값. 키는 사전 영역 "notice" 안의 경로다. */
const noticeTextSchema = mongoose.Schema(
  { key: String, params: mongoose.Schema.Types.Mixed },
  { _id: false }
);
const noticeI18nSchema = mongoose.Schema(
  {
    category: noticeTextSchema,
    title: noticeTextSchema,
    description: noticeTextSchema,
  },
  { _id: false }
);

/**
 * @memberof Models.Notification
 * @typedef TNotification
 *
 * @prop {ObjectId} _id
 * @prop {"sent"|"received"} type
 * @prop {ObjectId} user - user._id
 * @prop {string} userId - user.userId
 * @prop {string} userName - user.userName
 *
 * @prop {Object[]} toUserList - type이 sent인 경우; 수신자 목록을 나타냄
 * @prop {ObjectId} fromUser - type이 received인 경우; 발신자._id
 * @prop {string} fromUserId - type이 received인 경우; 발신자.userId
 * @prop {string} fromUserName - type이 received인 경우; 발신자.userName
 * @prop {boolean} checked=false - type이 received인 경우; 확인 여부
 * @prop {string?} category
 * @prop {string} title
 * @prop {string} description
 * @prop {Date} date
 * @prop {string} notificationType - 알림 유형 (direct|classInvitation|classCancellation|classApproval|classApprovalCancel|scheduleStart|newPost)
 * @prop {TRelatedEntity} relatedEntity - 관련 엔티티 정보
 * @prop {boolean} autoDeleteOnCheck - 확인 시 자동 삭제 여부
 * @prop {{category?: TNoticeText, title?: TNoticeText, description?: TNoticeText}} [i18n] - 서버가 만든 글의 종류와 값(`{ key, params }`). 저장된 글은 한국어 그대로이고, 영어를 쓰는 사람에게 다시 그릴 때만 쓴다(notices/catalog.js). 옛 알림·사용자가 쓴 글에는 없다
 *
 */
const notificationSchema = mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["sent", "received"],
      required: true,
    },
    user: { type: mongoose.Types.ObjectId, required: true },
    userId: {
      type: String,
      required: true,
    },
    userName: {
      type: String,
      required: true,
    },

    // when type is 'sent'
    toUserList: [userSchema],
    // when type is 'received'
    fromUser: mongoose.Types.ObjectId,
    fromUserId: String,
    fromUserName: String,
    checked: Boolean,

    category: String,
    title: {
      type: String,
      required: true,
    },
    description: String,
    // 서버가 만든 글의 종류와 값(선택). 없으면 저장된 글 그대로 보인다.
    i18n: { type: noticeI18nSchema, default: undefined },
    date: Date,

    // 알림 유형 (자동 알림용)
    notificationType: {
      type: String,
      enum: [
        "direct",
        "classInvitation",
        "classCancellation",
        "classApproval",
        "classApprovalCancel",
        "scheduleStart",
        "newPost",
        "reminder",
        "boardInvitation",
        "altFormApprovalRequest",
        "altFormApprovalResult",
        "formDeadline",
        "alterSchedule",
        "alterTrigger",
      ],
      default: "direct",
    },
    // 관련 엔티티 정보 (자동 알림용)
    relatedEntity: relatedEntitySchema,
    // 확인 시 자동 삭제 여부 (휘발성 알림)
    autoDeleteOnCheck: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

notificationSchema.index({
  user: 1,
  createdAt: -1,
});

// date는 알림이 생긴 실제 시각이다. 예전에는 서버의 벽시계 시각을 UTC인 것처럼 적어,
// 서버 시간대가 한국이면 9시간 뒤로 저장됐다(#2573). 그렇게 저장된 옛 알림 때문에 화면은 createdAt을 먼저 읽는다.
notificationSchema.pre("insertMany", function (next, docs) {
  const date = new Date();
  for (let doc of docs) {
    doc.date = date;
  }
  next();
});

export const Notification = (dbName) => {
  return conn[dbName].model("Notification", notificationSchema);
};
