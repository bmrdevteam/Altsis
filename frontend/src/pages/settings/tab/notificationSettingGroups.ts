/** 개인 알림 설정(설정 > 알림)의 유형 묶음 */
import { TNotificationSettings } from "types/notification";

export type SettingItem = {
  key: keyof TNotificationSettings;
  label: string;
  description: string;
};

type SettingGroup = {
  title: string;
  items: SettingItem[];
};

export const TYPE_GROUPS: SettingGroup[] = [
  {
    title: "수업",
    items: [
      {
        key: "classInvitation",
        label: "수업 초대",
        description: "수업에 초대되었을 때 알림을 받습니다",
      },
      {
        key: "classCancellation",
        label: "수업 초대 취소",
        description: "수업 초대가 취소되었을 때 알림을 받습니다",
      },
      {
        key: "classApproval",
        label: "수업 승인",
        description: "수업이 승인되었을 때 알림을 받습니다",
      },
      {
        key: "classApprovalCancel",
        label: "수업 승인 취소",
        description: "수업 승인이 취소되었을 때 알림을 받습니다",
      },
    ],
  },
  {
    title: "일정 · 리마인더",
    items: [
      {
        key: "scheduleStart",
        label: "일정 시작",
        description: "캘린더 일정이 시작될 때 알림을 받습니다",
      },
      {
        key: "reminder",
        label: "리마인더",
        description: "리마인더 시간이 되면 알림을 받습니다",
      },
    ],
  },
  {
    title: "보드 · 게시글",
    items: [
      {
        key: "newPost",
        label: "새 게시글",
        description: "보드에 새 게시글이 등록되었을 때 알림을 받습니다",
      },
      {
        key: "boardInvitation",
        label: "보드 초대",
        description: "보드에 초대되었을 때 알림을 받습니다",
      },
    ],
  },
  {
    title: "Alt 폼",
    items: [
      {
        key: "altFormApprovalRequest",
        label: "승인·회람 알림",
        description: "승인 요청·문서 회람 시 알림을 받습니다",
      },
      {
        key: "altFormApprovalResult",
        label: "승인 결과",
        description: "승인·반려 결과가 나왔을 때 알림을 받습니다",
      },
    ],
  },
  {
    title: "채팅",
    items: [
      {
        key: "chatMessage",
        label: "채팅 메시지",
        description:
          "새 채팅 메시지가 오면 잠금화면 알림을 받습니다 (잠금화면 알림 ON 필요)",
      },
    ],
  },
];
