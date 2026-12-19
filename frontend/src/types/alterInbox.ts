/** Alter 요청함(개인 AI에 초안 맡기기). 백엔드 services/alterInbox*.js와 같은 모양. */
export type TInboxStatus = "waiting" | "taken" | "returned" | "failed" | "cancelled";

export type TInboxRequest = {
  id: string;
  kind: string;
  kindLabel: string;
  title: string;
  status: TInboxStatus;
  createdAt: string;
  takenBy?: string;
  reason?: string;
  /** 요청 한 건 페이지 경로(선생님 화면에만). */
  pagePath?: string;
};

export type TInboxSetting = {
  enabled: boolean;
  emailNotify: boolean;
  webhookUrl: string;
  hasWebhookKey: boolean;
  version: number;
  lastWake: { at: string; status: string } | null;
};

export type TInboxOverview = {
  academyOn: boolean;
  mcpOn: boolean;
  /** 학원 메일 알림이 켜져 있는가(꺼져 있으면 메일로 알리기를 켜도 나가지 않는다). */
  mailOn: boolean;
  setting: TInboxSetting;
  version: number;
  requests: TInboxRequest[];
  kinds: { kind: string; label: string }[];
};

export type TInboxPreview = {
  open: boolean;
  sent: TInboxRequest | null;
  error?: string;
  preview?: {
    kind: string;
    kindLabel: string;
    title: string;
    brief: string;
    target: { board?: string };
    masked: number;
  };
  fingerprint?: string;
};

export const INBOX_STATUS_LABEL: Record<TInboxStatus, string> = {
  waiting: "대기",
  taken: "쓰는 중",
  returned: "돌아옴",
  failed: "못 씀",
  cancelled: "거둠",
};

/** 요청 한 건 페이지(로그인 없음)가 받는 것. */
export type TInboxRequestPage = {
  kind: string;
  kindLabel: string;
  title: string;
  brief: string;
  target: { board?: string };
  status: TInboxStatus;
  reason?: string;
  guide: string;
  accepting: boolean;
  fields: string[];
};
