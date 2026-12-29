/**
 * 학교 전체 알림 설정(학교 관리 「알림」).
 * 학교가 끈 알림은 아무에게도 가지 않고, 켠 알림은 각자의 설정을 따른다(서버 services/schoolNotifications.js).
 */
import i18n from "i18n";
import { TNotificationSettings } from "types/notification";
import {
  TBoardNotificationEventsSchool,
  TSchool,
  TSchoolNotificationEvents,
} from "types/schools";

type SchoolValues = Pick<
  TSchool,
  "notificationEvents" | "boardNotificationEvents"
>;

export type SchoolNotificationItem = { label: string } & (
  | { group: "notificationEvents"; key: keyof TSchoolNotificationEvents }
  | {
      group: "boardNotificationEvents";
      key: keyof TBoardNotificationEventsSchool;
    }
);

export type SchoolNotificationSection = {
  title: string;
  /** 보드를 쓰는 학교에만 보인다 */
  boardOnly?: boolean;
  items: SchoolNotificationItem[];
};

/** 이름은 개인 설정(설정 > 알림)의 같은 항목과 맞춘다. title·label은 읽을 때마다 화면 언어의 사전에서 찾는다. */
export const SCHOOL_NOTIFICATION_SECTIONS: SchoolNotificationSection[] = [
  {
    get title() { return i18n.t("common:schoolNoti.course"); },
    items: [
      {
        group: "notificationEvents",
        key: "classInvitation",
        get label() { return i18n.t("common:schoolNoti.courseInvite"); },
      },
      {
        group: "notificationEvents",
        key: "classCancellation",
        get label() { return i18n.t("common:schoolNoti.courseInviteCancel"); },
      },
      { group: "notificationEvents", key: "classApproval", get label() { return i18n.t("common:schoolNoti.courseApproval"); } },
      {
        group: "notificationEvents",
        key: "classApprovalCancel",
        get label() { return i18n.t("common:schoolNoti.courseApprovalCancel"); },
      },
    ],
  },
  {
    get title() { return i18n.t("common:schoolNoti.board"); },
    boardOnly: true,
    items: [
      { group: "boardNotificationEvents", key: "newPost", get label() { return i18n.t("common:schoolNoti.newPost"); } },
      {
        group: "boardNotificationEvents",
        key: "boardInvitation",
        get label() { return i18n.t("common:schoolNoti.boardInvite"); },
      },
      {
        group: "boardNotificationEvents",
        key: "altFormApprovalRequest",
        get label() { return i18n.t("common:schoolNoti.approvalRequest"); },
      },
      {
        group: "boardNotificationEvents",
        key: "altFormApprovalResult",
        get label() { return i18n.t("common:schoolNoti.approvalResult"); },
      },
      { group: "notificationEvents", key: "formReminder", get label() { return i18n.t("common:schoolNoti.formReminder"); } },
      { group: "notificationEvents", key: "formDeadline", get label() { return i18n.t("common:schoolNoti.formDeadline"); } },
    ],
  },
  {
    get title() { return i18n.t("common:schoolNoti.docs"); },
    items: [
      { group: "notificationEvents", key: "docApproval", get label() { return i18n.t("common:schoolNoti.docApproval"); } },
    ],
  },
  {
    get title() { return i18n.t("common:schoolNoti.schedule"); },
    items: [
      { group: "notificationEvents", key: "schoolEvent", get label() { return i18n.t("common:schoolNoti.schoolEvent"); } },
    ],
  },
];

/** 나머지 알림 가운데 학교가 켜야 가는 것. 서버 services/schoolNotifications.js의 OFF_BY_DEFAULT와 같다. */
const OFF_BY_DEFAULT: ReadonlySet<keyof TSchoolNotificationEvents> = new Set(["formDeadline"] as const);

const eventOn = (school: SchoolValues | undefined, key: keyof TSchoolNotificationEvents): boolean =>
  school?.notificationEvents?.[key] ?? !OFF_BY_DEFAULT.has(key);

/** 보드 알림은 기본 꺼짐, 나머지는 기본 켜짐(OFF_BY_DEFAULT는 꺼짐). */
export const isSchoolNotificationOn = (
  school: SchoolValues | undefined,
  item: SchoolNotificationItem,
): boolean =>
  item.group === "boardNotificationEvents"
    ? school?.boardNotificationEvents?.[item.key] === true
    : eventOn(school, item.key);

/**
 * 개인 설정의 이 유형을 학교가 꺼 두었는지. 켜도 받을 수 없는 스위치를 화면에서 알려 준다.
 * 결재 유형은 보드 결재와 문서 발급 결재가 함께 쓰므로 둘 다 꺼졌을 때만 꺼진 것이다.
 */
export const isOffAtSchool = (
  school: SchoolValues | undefined,
  type: keyof TNotificationSettings,
): boolean => {
  if (!school) return false;
  const boardOff = (key: keyof TBoardNotificationEventsSchool) =>
    school.boardNotificationEvents?.[key] !== true;
  switch (type) {
    case "classInvitation":
    case "classCancellation":
    case "classApproval":
    case "classApprovalCancel":
    case "formDeadline":
      return !eventOn(school, type);
    case "newPost":
    case "boardInvitation":
      return boardOff(type);
    case "altFormApprovalRequest":
    case "altFormApprovalResult":
      return boardOff(type) && !eventOn(school, "docApproval");
    default:
      return false;
  }
};
