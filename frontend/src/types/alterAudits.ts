/** GET /ai/alter/audits 한 줄. 관리자는 요약 필드만, 소유자는 전부 받는다. */
export type TAlterAuditRecord = {
  createdAt: string;
  expiresAt?: string;
  academyId?: string;
  userId?: string;
  userName?: string;
  role?: string;
  skillId?: string;
  kind?: string;
  decision?: string;
  reasonCode?: string;
  conversationId?: string;
  confirmationId?: string;
  costEstimate?: number;
  /** 라우터 비교(decision "shadow") 기록의 요약. 질문 글은 저장하지 않는다. */
  compare?: string;
  viewAcademyId?: string;
  viewFrom?: string;
  viewTo?: string;
  /** 단계 계획(#866)의 작업 id와 단계 번호. 작업별로 묶을 때 쓴다(#879). */
  taskId?: string;
  stepId?: string;
  /** 저장 뒤 다시 읽은 결과(#879): ok | failed | error | none */
  check?: string;
  /** 턴 기록(#875, 소유자만): 단계마다 시작 시각·걸린 시간·모델 호출, 적용된 턴 노트 id. */
  stages?: TAlterAuditStage[];
  noteIds?: string[];
};

/** 턴 기록의 단계 한 줄. at은 턴 시작부터, ms는 그 단계가 걸린 밀리초. */
export type TAlterAuditStage = {
  name: string;
  at: number;
  ms: number;
  modelCalls: number;
  error?: string;
  skipped?: boolean;
};

export type TAlterAuditMetrics = {
  calls: number;
  denies: number;
  denyRate: number;
  bySkill: Record<string, { calls: number; denies: number; denyRate: number }>;
  costEstimate?: number;
  purged?: number;
};

export type TAlterAuditView = {
  records: TAlterAuditRecord[];
  metrics: TAlterAuditMetrics;
  truncated: boolean;
  limit: number;
  /** 턴 기록을 읽을 때만: 노트 id → 붙는 조건(#875). */
  noteWhen?: Record<string, string>;
};
