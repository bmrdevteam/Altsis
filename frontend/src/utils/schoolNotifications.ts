/**
 * 학교 전체 알림 설정(학교 관리 「알림」).
 * 학교가 끈 알림은 아무에게도 가지 않고, 켠 알림은 각자의 설정을 따른다(서버 services/schoolNotifications.js).
 */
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

/** 이름은 개인 설정(설정 > 알림)의 같은 항목과 맞춘다. */
export const SCHOOL_NOTIFICATION_SECTIONS: SchoolNotificationSection[] = [
  {
    title: "수업",
    items: [
      {
        group: "notificationEvents",
        key: "classInvitation",
        label: "수업 초대",
      },
      {
        group: "notificationEvents",
        key: "classCancellation",
        label: "수업 초대 취소",
      },
      { group: "notificationEvents", key: "classApproval", label: "수업 승인" },
      {
        group: "notificationEvents",
        key: "classApprovalCancel",
        label: "수업 승인 취소",
      },
    ],
  },
  {
    title: "보드",
    boardOnly: true,
    items: [
      { group: "boardNotificationEvents", key: "newPost", label: "새 게시글" },
      {
        group: "boardNotificationEvents",
        key: "boardInvitation",
        label: "보드 초대",
      },
      {
        group: "boardNotificationEvents",
        key: "altFormApprovalRequest",
        label: "승인·회람",
      },
      {
        group: "boardNotificationEvents",
        key: "altFormApprovalResult",
        label: "승인 결과",
      },
      { group: "notificationEvents", key: "formReminder", label: "제출 요청" },
    ],
  },
  {
    title: "문서",
    items: [
      { group: "notificationEvents", key: "docApproval", label: "발급 결재" },
    ],
  },
  {
    title: "일정",
    items: [
      { group: "notificationEvents", key: "schoolEvent", label: "학교 일정" },
    ],
  },
];

/** 보드 알림은 기본 꺼짐, 나머지는 기본 켜짐. */
export const isSchoolNotificationOn = (
  school: SchoolValues | undefined,
  item: SchoolNotificationItem,
): boolean =>
  item.group === "boardNotificationEvents"
    ? school?.boardNotificationEvents?.[item.key] === true
    : school?.notificationEvents?.[item.key] !== false;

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
      return school.notificationEvents?.[type] === false;
    case "newPost":
    case "boardInvitation":
      return boardOff(type);
    case "altFormApprovalRequest":
    case "altFormApprovalResult":
      return boardOff(type) && school.notificationEvents?.docApproval === false;
    default:
      return false;
  }
};
