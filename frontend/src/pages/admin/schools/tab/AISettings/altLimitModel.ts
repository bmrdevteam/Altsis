import type { TAiUsageLimitSummary, TAltLimitRole } from "types/academies";

export const ALT_ROLES: TAltLimitRole[] = ["manager", "teacher", "student"];
/** 한도를 한 번도 정하지 않은 학원에 채워 두는 값 */
export const SUGGESTED_ALTS: Record<TAltLimitRole, number> = { manager: 200, teacher: 100, student: 30 };
/** 기본 모델에서 질문 한 번에 드는 Alt(2026년 12월 사용 기록 평균) */
const ALTS_PER_QUESTION = 3.7;
export const SCHOOL_DAYS = 20;

export type TAltDraft = Record<TAltLimitRole, string>;

export const altsOf = (text: string) => Math.round(Math.max(0, Number(text) || 0) * 10000) / 10000;

export const draftOf = (summary: TAiUsageLimitSummary): TAltDraft => {
  const { roles } = summary.limits;
  return Object.fromEntries(ALT_ROLES.map((role) => [role, String(roles[role] || SUGGESTED_ALTS[role])])) as TAltDraft;
};

/** 하루 Alt로 할 수 있는 질문 수(어림) */
export const questionsFor = (alts: number, altRate: number) => Math.floor(alts / (ALTS_PER_QUESTION * altRate));

/** 역할의 모든 사람이 한 달(20일) 내내 다 쓸 때의 Alt */
export const fullUse = (draft: TAltDraft, counts: TAiUsageLimitSummary["counts"], role: TAltLimitRole) =>
  altsOf(draft[role]) * counts[role] * SCHOOL_DAYS;
