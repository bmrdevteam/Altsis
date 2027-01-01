/**
 * Notification Service namespace
 * @namespace Services.NotificationService
 */

import { Notification, NotificationSetting, School } from "../models/index.js";
import { getIoNotification } from "../utils/webSocket.js";
import { sendWebPushesForNotifications } from "./webPush.js";
import {
  EMAIL_DEFAULTS_VERSION,
  sendNotificationEmails,
} from "./notificationEmail.js";
import { filterRecipientsBySettings } from "./calendarEventNotify.js";
import { logger } from "../log/logger.js";
import { emitDomainEvent } from "../events/domainEvents.js";
import {
  isSchoolNotificationOn,
  schoolNotificationKeyOf,
} from "./schoolNotifications.js";

/**
 * 학교/보드 수준 알림 이벤트 활성화 여부 확인
 * @param {string} academyId
 * @param {string} schoolId - school._id
 * @param {Object} board - board document (또는 null)
 * @param {string} notificationType - 알림 유형
 * @returns {Promise<boolean>} true면 발송 가능
 */
export const isBoardNotificationEnabled = async (
  academyId,
  schoolId,
  board,
  notificationType
) => {
  // 1. 학교 수준 확인
  const school = await School(academyId).findById(schoolId);
  if (school?.boardNotificationEvents?.[notificationType] !== true) {
    return false;
  }

  // 2. 보드 수준 확인
  if (board?.notificationEvents?.[notificationType] !== true) {
    return false;
  }

  return true;
};

/**
 * 자동 알림 발송
 * @memberof Services.NotificationService
 * @function sendAutoNotification
 *
 * @param {Object} params
 * @param {string} params.academyId - 아카데미 ID
 * @param {Array} params.toUserList - 수신자 목록 [{user, userId, userName}]
 * @param {string} params.notificationType - 알림 유형
 * @param {string} params.category - 카테고리
 * @param {string} params.title - 제목
 * @param {string} params.description - 내용
 * @param {Object} [params.i18n] - 글의 종류와 값(notices/catalog.js가 만든다). 저장된 글 옆에 그대로 저장한다
 * @param {Object} params.relatedEntity - 관련 엔티티 {type, id}
 * @param {Object} params.fromUser - 발신자 정보 (선택)
 * @param {*} params.schoolId - 이 일이 일어난 학교의 _id. 학교 설정을 따르는 알림(schoolNotificationKeyOf)에는 꼭 넘긴다
 *
 * @returns {Promise<Array>} 생성된 알림 목록
 */
/** 결재 요청 알림이지만 보드 제출 기록이 아니라 Alter 이벤트(approval_requested)를 내지 않는 대상. */
const NO_APPROVAL_EVENT_TYPES = new Set(["alterConversation", "docRequest"]);

export const sendAutoNotification = async ({
  academyId,
  toUserList,
  notificationType,
  category,
  title,
  description,
  i18n,
  relatedEntity,
  fromUser,
  formName,
  boardName,
  schoolId,
}) => {
  try {
    if (!toUserList?.length) {
      return [];
    }

    // 학교에서 끈 알림은 개인 설정과 상관없이 어디로도 보내지 않는다.
    const schoolKey = schoolNotificationKeyOf(notificationType, relatedEntity?.type);
    if (schoolKey && !(await isSchoolNotificationOn(academyId, schoolId, schoolKey))) {
      return [];
    }

    // 알림 설정 확인 - 해당 유형의 알림을 받지 않는 사용자 필터링
    const userIds = toUserList.map((u) => u.userId).filter(Boolean);
    const userObjectIds = toUserList.map((u) => u.user).filter(Boolean);
    const settingQuery = { $or: [] };
    if (userIds.length) {
      settingQuery.$or.push({ userId: { $in: userIds } });
    }
    if (userObjectIds.length) {
      settingQuery.$or.push({ user: { $in: userObjectIds } });
    }

    const notificationSettings =
      settingQuery.$or.length > 0
        ? await NotificationSetting(academyId).find(settingQuery)
        : [];

    const settingsMap = {};
    for (let setting of notificationSettings) {
      if (setting.userId) {
        settingsMap[setting.userId] = setting.settings;
      }
    }

    // 알림 설정에서 해당 유형을 끈 사용자 제외 (user ObjectId + userId 매칭)
    const filteredUsers = filterRecipientsBySettings(
      toUserList,
      notificationSettings,
      notificationType
    );

    if (filteredUsers.length === 0) {
      return [];
    }

    // 알림 생성
    const notifications = filteredUsers.map((user) => ({
      type: "received",
      user: user.user,
      userId: user.userId,
      userName: user.userName,
      checked: false,
      fromUser: fromUser?._id || null,
      fromUserId: fromUser?.userId || "system",
      fromUserName: fromUser?.userName || "시스템",
      category,
      title,
      description,
      ...(i18n && Object.keys(i18n).length > 0 ? { i18n } : {}),
      notificationType,
      relatedEntity,
      autoDeleteOnCheck: true,
    }));

    const createdNotifications = await Notification(academyId).insertMany(
      notifications
    );

    // WebSocket으로 알림 전송 (Socket.io Room 사용)
    const io = getIoNotification();
    if (io) {
      const notifiedRooms = new Set();
      for (const notification of createdNotifications) {
        const room = `${academyId}/${notification.userId}`;
        if (!notifiedRooms.has(room)) {
          io.to(room).emit("listen", "update notifications");
          notifiedRooms.add(room);
        }
      }
      logger.info(`WebSocket events sent to ${notifiedRooms.size} room(s)`);
    }

    // Web Push (옵트인 사용자, 중요 유형만) — 실패해도 인앱 알림은 유지
    sendWebPushesForNotifications({
      academyId,
      notifications: createdNotifications,
      settingsByUserId: settingsMap,
    }).catch((err) => {
      logger.warn(`sendWebPushesForNotifications failed: ${err.message}`);
    });

    sendNotificationEmails({
      academyId,
      notifications: createdNotifications,
      settingsByUserId: settingsMap,
    }).catch((err) => {
      logger.warn(`sendNotificationEmails failed: ${err.message}`);
    });

    if (
      notificationType === "altFormApprovalRequest" &&
      !NO_APPROVAL_EVENT_TYPES.has(relatedEntity?.type)
    ) {
      for (const user of filteredUsers) {
        emitDomainEvent("approval_requested", {
          academyId,
          entityType: relatedEntity?.type || "altSheetRow",
          entityId: String(relatedEntity?.id || ""),
          actorUserId: String(fromUser?._id || ""),
          title,
          formName,
          boardName,
          kind: "approval",
          recipientUserId: String(user.user || ""),
          notificationType,
        });
      }
    }

    return createdNotifications;
  } catch (err) {
    logger.error(`sendAutoNotification failed: ${err.message}`);
    throw err;
  }
};

/**
 * 알림 설정 조회 (없으면 생성)
 * @memberof Services.NotificationService
 * @function getOrCreateNotificationSetting
 *
 * @param {string} academyId - 아카데미 ID
 * @param {Object} user - 사용자 객체
 *
 * @returns {Promise<Object>} 알림 설정
 */
export const getOrCreateNotificationSetting = async (academyId, user) => {
  let setting = await NotificationSetting(academyId).findOne({ user: user._id });

  if (!setting) {
    // 처음 들어온 사람의 화면은 설정을 한꺼번에 여러 번 부른다. 늦은 쪽은 먼저 만든 것을 쓴다.
    setting = await NotificationSetting(academyId).create({
      user: user._id,
      userId: user.userId,
      userName: user.userName,
      settings: {
        classInvitation: true,
        classCancellation: true,
        classApproval: true,
        classApprovalCancel: true,
        scheduleStart: true,
        newPost: true,
        chatMessage: true,
        soundEnabled: true,
        reminder: true,
        boardInvitation: true,
        altFormApprovalRequest: true,
        altFormApprovalResult: true,
        formDeadline: true,
        eventReminderDefault: 15,
        webPushEnabled: false,
        emailEnabled: true,
        emailDefaultsVersion: EMAIL_DEFAULTS_VERSION,
      },
    }).catch(async (err) => {
      const made = err?.code === 11000 && (await NotificationSetting(academyId).findOne({ user: user._id }));
      if (!made) throw err;
      return made;
    });
  } else if (
    (Number(setting.settings?.emailDefaultsVersion) || 0) <
    EMAIL_DEFAULTS_VERSION
  ) {
    setting.settings.emailEnabled = true;
    setting.settings.emailDefaultsVersion = EMAIL_DEFAULTS_VERSION;
    await setting.save();
  }

  return setting;
};

/**
 * 알림을 확인했음을 같은 사용자의 다른 기기(휴대폰·PC)에 알린다.
 * 받은 쪽은 목록과 뱃지를 다시 불러온다.
 */
export const notifyNotificationsChecked = (user) => {
  const io = getIoNotification();
  if (!io || !user?.academyId || !user?.userId) return;
  io.to(`${user.academyId}/${user.userId}`).emit("checked");
};

/**
 * 할 일이 끝난 「결재 요청」 알림 가운데 읽지 않은 것을 거둔다(#2368: 눌러도 결재할 것이 없었다). 실패해도 결재·취소는 그대로다.
 * @param {{ academyId: string, entity: { type: string, id: any }, userId?: string }} params - userId를 주면 그 사람 것만
 */
export const withdrawApprovalRequestNotices = async ({ academyId, entity, userId }) => {
  try {
    const unread = {
      type: "received",
      notificationType: "altFormApprovalRequest",
      "relatedEntity.type": entity.type,
      "relatedEntity.id": entity.id,
      checked: false,
      ...(userId && { userId }),
    };
    const people = await Notification(academyId).find(unread).select("userId").lean();
    if (!people.length) return;
    await Notification(academyId).deleteMany(unread);
    for (const one of people) notifyNotificationsChecked({ academyId, userId: one.userId });
  } catch (err) {
    logger.warn(`approval request notice withdraw failed: ${err?.message || err}`);
  }
};
