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
  maskedQuery?: string;
  viewAcademyId?: string;
  viewFrom?: string;
  viewTo?: string;
  /** 단계 계획(#866)의 작업 id와 단계 번호. 작업별로 묶을 때 쓴다(#879). */
  taskId?: string;
  stepId?: string;
  /** 저장 뒤 다시 읽은 결과(#879): ok | failed | error | none */
  check?: string;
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
};
