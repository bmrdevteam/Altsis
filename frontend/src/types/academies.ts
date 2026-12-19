export type TAiUsageLimits = {
  enabled: boolean;
  /** 1인당 일(UTC) Alt 한도. 1 Alt = 10,000 토큰 */
  dailyUserAlts: number;
  /** @deprecated use dailyUserAlts */
  monthlyUserTokens?: number;
};

export type TAcademyPlans = {
  alt: {
    enabled: boolean;
    seasonSeatLimit: number | null;
    unitPrice: number;
  };
  shift: {
    enabled: boolean;
    storageLimitBytes: number | null;
    usedBytes: number;
    usageSyncedAt?: string | null;
    unitPrice: number;
  };
  ctrl: {
    enabled: boolean;
    tokenLimit: number | null;
    usedTokens: number;
    usageMonth?: string;
    unitPrice: number;
  };
};

export type TAcademyPlanUsage = {
  seats: number;
  storageBytes: number;
  storageCategories: Array<{
    name: string;
    totalBytes: number;
    count: number;
  }>;
  tokens: number;
};

export type TAcademyPlanPrice = {
  alt: number;
  shift: number;
  ctrl: number;
};

export type TAcademy = {
  _id: string;
  academyId: string;
  academyName: string;
  adminId: string;
  adminName: string;
  email?: string;
  tel?: string;
  isActivated?: boolean;
  chatEnabled?: boolean;
  boardEnabled?: boolean;
  aiEnabled?: boolean;
  alterSchedulesEnabled?: boolean;
  alterEventTriggersEnabled?: boolean;
  alterMcpEnabled?: boolean;
  /** Alter 요청함: 선생님이 개인 AI(MCP)에 초안을 맡김. 기본 꺼짐. */
  alterInboxEnabled?: boolean;
  alterStudentModeEnabled?: boolean;
  alterDmEnabled?: boolean;
  alterGoogleCalendarEnabled?: boolean;
  alterExternalMcpEnabled?: boolean;
  alterGoogleDriveEnabled?: boolean;
  webSearchEnabled?: boolean;
  imageGenEnabled?: boolean;
  sitePublishEnabled?: boolean;
  legacyDocumentViewer?: boolean;
  sitePublished?: boolean;
  emailNotifyEnabled?: boolean;
  aiProvider?: "openai" | "anthropic" | "gemini";
  aiUsageLimits?: TAiUsageLimits;
  plans?: TAcademyPlans;
  /** AI 키 출처 (플랜 조회 응답에 포함) */
  aiKeySource?: "platform" | "academy";
};

export type TEmailNotifyTypes = {
  classInvitation: boolean;
  classCancellation: boolean;
  classApproval: boolean;
  classApprovalCancel: boolean;
  boardInvitation: boolean;
  altFormApprovalRequest: boolean;
  altFormApprovalResult: boolean;
  reminder: boolean;
};

/** platform: 소유자 기본 제공 · academy: 아카데미 자체 등록 */
export type TSettingSource = "platform" | "academy";

export type TAcademyEmailSmtp = {
  emailNotifyEnabled: boolean;
  /** 실제 발송 서버 */
  source: TSettingSource;
  /** 소유자 기본 메일 서버가 준비되었는지 */
  platformAvailable: boolean;
  /** 지금 선택으로 메일을 보낼 수 있는지 */
  ready: boolean;
  /** 아카데미 자체 SMTP가 저장되어 있는지 */
  configured: boolean;
  smtp: {
    configured: boolean;
    host: string | null;
    port: number;
    secure: boolean;
    user: string | null;
    from: string | null;
  };
  emailNotifyTypes: TEmailNotifyTypes;
};

/** 아카데미 관리자에게 보이는 소유자 기본 AI 상태 (키는 보이지 않는다) */
export type TPlatformAiAvailability = {
  available: boolean;
  provider: "openai" | "anthropic" | "gemini" | null;
  model: string | null;
};

/** 소유자 플랫폼 설정 (비밀값은 마스킹) */
export type TPlatformSettings = {
  ai: {
    configured: boolean;
    provider: "openai" | "anthropic" | "gemini";
    model: string;
    apiKeyHint: string | null;
  };
  email: {
    configured: boolean;
    host: string;
    port: number;
    secure: boolean;
    user: string;
    from: string;
  };
};
