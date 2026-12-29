export type TNotificationType =
  | "classInvitation"
  | "classCancellation"
  | "classApproval"
  | "classApprovalCancel"
  | "scheduleStart"
  | "newPost"
  | "reminder"
  | "boardInvitation"
  | "altFormApprovalRequest"
  | "altFormApprovalResult"
  | "formDeadline"
  | "alterSchedule"
  | "alterTrigger";

export type TRelatedEntity = {
  type:
    | "enrollment"
    | "syllabus"
    | "calendarEvent"
    | "post"
    | "reminder"
    | "board"
    | "altSheetRow"
    | "altForm"
    | "alterConversation"
    | "docRequest"
    | "docIssue";
  id: string;
};

/** 서버가 만든 알림 글의 종류와 값. 키는 사전 영역 "notice" 안의 경로다(backend/src/notices/catalog.js). */
export type TNoticeText = { key: string; params?: Record<string, string | number> };
export type TNoticeI18n = { category?: TNoticeText; title?: TNoticeText; description?: TNoticeText };

export type TNotification = {
  type: "sent" | "received";
  _id: string;
  user: string;
  userId: string;
  userName: string;
  toUserList?: { user: string; userId: string; userName: string }[];
  fromUser?: string;
  fromUserId?: string;
  fromUserName?: string;
  checked?: boolean;
  category?: string;
  title: string;
  description?: string;
  /** 영어 화면에서 사전으로 그릴 때 쓴다. 없으면(옛 알림·사용자가 쓴 글) 저장된 글 그대로 보인다. */
  i18n?: TNoticeI18n;
  date: Date;
  /** 알림이 생긴 실제 시각. 시간 표시는 date보다 이것을 먼저 쓴다(utils/notificationFormat.ts) */
  createdAt?: Date | string;
  notificationType?: TNotificationType;
  relatedEntity?: TRelatedEntity;
  autoDeleteOnCheck?: boolean;
};

export type TNotificationReceived = TNotification & {
  type: "received";
  fromUser: string;
  fromUserId: string;
  fromUserName: string;
  checked: boolean;
};

export type TNotificationSettings = {
  classInvitation: boolean;
  classCancellation: boolean;
  classApproval: boolean;
  classApprovalCancel: boolean;
  scheduleStart: boolean;
  newPost: boolean;
  chatMessage: boolean;
  soundEnabled: boolean;
  reminder: boolean;
  boardInvitation?: boolean;
  altFormApprovalRequest?: boolean;
  altFormApprovalResult?: boolean;
  /** 활동 마감과 제출 요청 결과(교사) */
  formDeadline?: boolean;
  eventReminderDefault: number;
  /** 잠금화면 Web Push (기본 false, 옵트인) */
  webPushEnabled?: boolean;
  /** 이메일 알림 수신 (기본 true) */
  emailEnabled?: boolean;
};
