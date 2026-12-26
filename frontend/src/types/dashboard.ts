export type TDashboardPeriod = 7 | 14 | 30;
export type TDashboardScope = "school" | "academy";

export type TDashboardSummary = {
  totalStudents: number;
  totalTeachers: number;
  totalCourses: number;
  totalEnrollments: number;
};

export type TSeasonStat = {
  _id: string;
  year: string;
  term: string;
  isActivated: boolean;
  studentCount: number;
  teacherCount: number;
};

export type TTrafficStat = {
  date: string;
  requests: number;
  avgResponseTime: number;
  dataIn: number;
  dataOut: number;
  uniqueUsers: number;
};

export type TStorageStat = {
  /** 분류 키(utils/storageCategoryLabel.ts) */
  key?: string;
  name: string;
  count: number;
  totalSize: number;
};

export type TAIUsageTopUser = {
  userId: string;
  userName: string;
  requests: number;
  totalTokens: number;
  /** 모델 배수를 곱한 토큰. Alt는 이 수로 센다 */
  altTokens: number;
  totalAlts: number;
};

export type TAIUsageByFeature = {
  feature: string;
  /** 서버가 붙인 화면 말(#2572) */
  label?: string;
  requests: number;
  totalTokens: number;
  /** 모델 배수를 곱한 토큰. Alt는 이 수로 센다 */
  altTokens: number;
  totalAlts: number;
};

export type TAIUsage = {
  daily: {
    date: string;
    requests: number;
    totalTokens: number;
    /** 모델 배수를 곱한 토큰. Alt는 이 수로 센다 */
    altTokens: number;
  }[];
  total: {
    requests: number;
    totalTokens: number;
    /** 모델 배수를 곱한 토큰. Alt는 이 수로 센다 */
    altTokens: number;
    promptTokens: number;
    candidatesTokens: number;
    thoughtsTokens: number;
  };
  totalAlts?: number;
  tokensPerAlt?: number;
  topUsers?: TAIUsageTopUser[];
  byFeature?: TAIUsageByFeature[];
};

export type TMyAiUsage = {
  period: "day";
  usedTokens: number;
  usedAlts: number;
  requests: number;
  limitEnabled: boolean;
  limitAlts: number | null;
  remainingAlts: number | null;
  /** 오늘 쓴 Alt가 0으로 돌아가는 때(학교 시간대의 다음 0시) */
  resetsAt?: string;
  tokensPerAlt: number;
  /** @deprecated use limitAlts */
  limitTokens?: number | null;
  /** @deprecated use remainingAlts */
  remainingTokens?: number | null;
  /** 입력칸에서 고를 수 있는 고급 모델과 기본 모델의 이름. 고를 수 없으면 null. */
  upper?: { name: string; baseName: string } | null;
};

export type TDashboardDelta = {
  absolute: number | null;
  percent: number | null;
};

export type TDashboardDeltas = {
  summary: {
    totalStudents: TDashboardDelta;
    totalTeachers: TDashboardDelta;
    totalCourses: TDashboardDelta;
    totalEnrollments: TDashboardDelta;
  };
  traffic: {
    requests: TDashboardDelta;
    avgResponseTime: TDashboardDelta;
    dataOut: TDashboardDelta;
    uniqueUsers: TDashboardDelta;
  };
  ai: {
    requests: TDashboardDelta;
    totalTokens: TDashboardDelta;
    /** 모델 배수를 곱한 토큰. Alt는 이 수로 센다 */
    altTokens: TDashboardDelta;
  };
};

export type TDashboardMeta = {
  period: TDashboardPeriod;
  scope: TDashboardScope;
  academyOnlyMetrics: ("traffic" | "storage" | "ai")[];
  comparedTo: "previousSeason" | null;
  trafficComparedTo: "previousPeriod";
};

export type TDashboard = {
  summary: TDashboardSummary;
  seasonStats: TSeasonStat[];
  trafficStats: TTrafficStat[];
  storageStats: TStorageStat[];
  aiUsage: TAIUsage;
  deltas: TDashboardDeltas;
  meta: TDashboardMeta;
};
