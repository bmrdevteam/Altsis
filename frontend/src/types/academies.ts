export type TAltLimitRole = "manager" | "teacher" | "student";

/** 역할과 다르게 정한 사람의 하루 Alt */
export type TAiUserLimit = { user: string; userId: string; userName: string; dailyAlts: number };

export type TAiUsageLimits = {
  enabled: boolean;
  /** 역할별 값 가운데 가장 큰 것(역할별 값을 두기 전에는 모든 사용자의 값) */
  dailyUserAlts: number;
  roles: Record<TAltLimitRole, number>;
  users: TAiUserLimit[];
};

/** GET /academies/:academyId/ai/usage-limits */
export type TAiUsageLimitSummary = {
  limits: TAiUsageLimits;
  counts: Record<TAltLimitRole, number>;
  /** 소유자 기본 키를 쓰는 학원의 월 한도. 자체 키면 null */
  monthlyLimitAlts: number | null;
  /** 지금 모델의 Alt 배수 */
  altRate: number;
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
    /** 분류 키(화면 이름은 이 키로 사전에서 찾는다). 옛 서버 응답에는 없다. */
    key?: string;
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
  alterAgentEnabled?: boolean;
  alterSchedulesEnabled?: boolean;
  alterEventTriggersEnabled?: boolean;
  alterMcpEnabled?: boolean;
  alterStudentModeEnabled?: boolean;
  alterDmEnabled?: boolean;
  alterDmReadEnabled?: boolean;
  alterGoogleCalendarEnabled?: boolean;
  alterExternalMcpEnabled?: boolean;
  alterGoogleDriveEnabled?: boolean;
  webSearchEnabled?: boolean;
  imageGenEnabled?: boolean;
  legacyDocumentViewer?: boolean;
  /** 자료 드라이브(폴더·업로드) 스위치 (소유자) */
  driveEnabled?: boolean;
  /** 언어 전환 스위치 (소유자). 꺼져 있으면 화면은 한국어로만 나온다 */
  i18nEnabled?: boolean;
  /** 사용자가 언어를 고르지 않았을 때 쓰는 학원 기본 언어 */
  defaultLocale?: "ko" | "en";
  /** 학교 시간대(IANA 이름). 저장하지 않으면 없다 (소유자) */
  timezone?: string;
  emailNotifyEnabled?: boolean;
  aiProvider?: "openai" | "anthropic" | "gemini";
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
