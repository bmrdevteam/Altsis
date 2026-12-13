/**
 * 아카데미 사용자별 일일 Alt 한도(aiUsageLimits). 화면(학교 관리 > AI)과 Alter 설정 바꾸기가 같은 규칙을 쓴다(#966).
 * 아카데미 하나에 하나뿐인 값이라, 어느 학교 AI 탭에서 바꿔도 아카데미 모든 사용자에게 적용된다.
 */

import { TOKENS_PER_ALT } from "./aiUsageQuota.js";

/** 한도를 바꿀 수 있는 등급(라우트 isOwAdManager와 같다). admin·manager는 자기 아카데미만. */
export const canManageAiUsageLimits = (user, academyId) => {
  const auth = String(user?.auth || "");
  if (auth === "owner") return true;
  if (auth !== "admin" && auth !== "manager") return false;
  return String(user?.academyId || "") === String(academyId || "");
};

/** 저장할 값. 켰는데 한도가 0 이하면 error. */
export const normalizeAiUsageLimits = ({ enabled, dailyUserAlts, monthlyUserTokens } = {}) => {
  const on = !!enabled;
  const rawAlts = dailyUserAlts ?? (monthlyUserTokens != null ? Number(monthlyUserTokens) / TOKENS_PER_ALT : 0);
  const alts = Math.round(Math.max(0, Number(rawAlts) || 0) * 10000) / 10000;
  if (on && alts <= 0) return { error: "dailyUserAlts" };
  return { value: { enabled: on, dailyUserAlts: alts, monthlyUserTokens: 0 } };
};

/** 지금 값(옛 monthlyUserTokens도 Alt로 읽는다). */
export const readAiUsageLimits = (academy) => {
  const limits = academy?.aiUsageLimits || {};
  const alts =
    limits.dailyUserAlts ?? (limits.monthlyUserTokens != null ? Number(limits.monthlyUserTokens) / TOKENS_PER_ALT : 0);
  return { enabled: !!limits.enabled, dailyUserAlts: Number(alts) || 0 };
};
