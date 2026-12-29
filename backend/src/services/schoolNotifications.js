/**
 * 학교 전체 알림 설정.
 *
 * 규칙: 학교가 끈 알림은 앱·잠금화면·메일 어디로도 가지 않고, 학교가 켠 알림은 각자의 알림 설정을 따른다.
 * 학교가 정하는 것은 학교나 다른 사람이 보내는 알림뿐이다. 내가 나에게 거는 알림(내 일정·리마인더·Alter 예약)과
 * 채팅은 개인 설정만 따른다.
 *
 * 저장하는 곳은 School 안의 두 칸이다.
 * - boardNotificationEvents: 보드가 보내는 알림. 기본 꺼짐이고 보드 설정도 켜져야 간다(notifications.js isBoardNotificationEnabled).
 * - notificationEvents: 나머지. 기본 켜짐이라 값이 없는 학교는 지금처럼 알림이 간다. 학교가 켜야 가는 것은 OFF_BY_DEFAULT에 적는다.
 */
import { logger } from "../log/logger.js";
import { School } from "../models/index.js";
import { shouldExpandRecipientsToSchool } from "./calendarEventNotify.js";

export const SCHOOL_NOTIFICATION_KEYS = [
  "classInvitation",
  "classCancellation",
  "classApproval",
  "classApprovalCancel",
  "docApproval",
  "schoolEvent",
  "formReminder",
  "formDeadline",
];

/** notificationEvents 가운데 학교가 켜야 가는 것. 화면의 utils/schoolNotifications.ts와 같다. */
const OFF_BY_DEFAULT = new Set(["formDeadline"]);

export const BOARD_NOTIFICATION_KEYS = [
  "newPost",
  "boardInvitation",
  "altFormApprovalRequest",
  "altFormApprovalResult",
  "formDeadlineCalendar",
];

/** 학교에서 끈 알림을 사람이 직접 보내려 할 때의 응답 문구(화면·Alter가 우리말로 바꾼다). */
export const SCHOOL_NOTIFICATION_OFF = "SCHOOL_NOTIFICATION_OFF";

const CLASS_TYPES = new Set([
  "classInvitation",
  "classCancellation",
  "classApproval",
  "classApprovalCancel",
]);
const APPROVAL_TYPES = new Set(["altFormApprovalRequest", "altFormApprovalResult"]);

/**
 * 이 알림을 다스리는 학교 설정 칸. 없으면(null) 발송 함수가 볼 학교 설정이 없다.
 * 보드 알림은 보드 설정과 함께 부르는 쪽(isBoardNotificationEnabled)이, 학교 일정은 받는 사람을 모을 때
 * (notifiesWholeSchool) 본다.
 * @param {string} notificationType
 * @param {string} [entityType] relatedEntity.type
 * @returns {string|null}
 */
export const schoolNotificationKeyOf = (notificationType, entityType) => {
  if (CLASS_TYPES.has(notificationType) || notificationType === "formDeadline") return notificationType;
  if (APPROVAL_TYPES.has(notificationType) && entityType === "docRequest") return "docApproval";
  if (notificationType === "reminder" && entityType === "altForm") return "formReminder";
  return null;
};

/**
 * 학교가 이 알림을 켜 두었는지. 값이 없으면 켜짐(OFF_BY_DEFAULT는 꺼짐).
 * @param {string} academyId
 * @param {*} schoolId school._id
 * @param {string} key SCHOOL_NOTIFICATION_KEYS 중 하나
 * @returns {Promise<boolean>}
 */
export const isSchoolNotificationOn = async (academyId, schoolId, key) => {
  if (!schoolId) {
    logger.warn(`school notification "${key}" sent without a school`);
    return !OFF_BY_DEFAULT.has(key);
  }
  const school = await School(academyId)
    .findById(schoolId)
    .select("notificationEvents")
    .lean();
  return school?.notificationEvents?.[key] ?? !OFF_BY_DEFAULT.has(key);
};

/** 이 일정의 알림이 학교 사람 모두에게 가는지. 학교가 「학교 일정」을 끄면 일정을 만든 사람만 받는다. */
export const notifiesWholeSchool = async (academyId, event) =>
  shouldExpandRecipientsToSchool(event) &&
  (await isSchoolNotificationOn(academyId, event.school, "schoolEvent"));

const GROUPS = {
  notificationEvents: SCHOOL_NOTIFICATION_KEYS,
  boardNotificationEvents: BOARD_NOTIFICATION_KEYS,
};

/**
 * 요청에서 바꿀 칸만 골라 $set으로 만든다. 보낸 칸만 바뀌어, 두 사람이 다른 칸을 함께 바꿔도 서로 덮어쓰지 않는다.
 * @param {object} body { notificationEvents?, boardNotificationEvents? }
 * @returns {{ set?: Record<string, boolean>, invalid?: string }}
 */
export const parseSchoolNotificationPatch = (body) => {
  const set = {};
  for (const [group, keys] of Object.entries(GROUPS)) {
    for (const key of keys) {
      const value = body?.[group]?.[key];
      if (value === undefined) continue;
      if (typeof value !== "boolean") return { invalid: `${group}.${key}` };
      set[`${group}.${key}`] = value;
    }
  }
  return { set };
};
