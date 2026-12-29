/**
 * 학교 관리 > AI의 「역할별 하루 Alt」 표에 쓰는 값: 지금 한도, 역할별 인원, 학원의 월 한도, 지금 모델의 Alt 배수.
 * 인원은 한도와 같은 규칙으로 센다(관리자가 먼저, 다음이 교사). 이번 학기에 등록된 사람만 센다.
 */
import { altRateOf, TOKENS_PER_ALT } from "../constants/aiAltRates.js";
import { hasAnySchoolManagerRole } from "../utils/schoolManager.js";
import { loadAcademyForAi } from "./aiCredentials.js";
import { readAiUsageLimits } from "./aiUsageLimits.js";
import { normalizePlans } from "./entitlement.js";

/** @returns {{ manager: number, teacher: number, student: number }} */
export const countAltRoles = (users, registrations) => {
  const active = new Map(users.map((user) => [String(user._id), user]));
  const managers = new Set(users.filter(hasAnySchoolManagerRole).map((user) => String(user._id)));
  const idsOf = (role) =>
    registrations.filter((row) => row.role === role && active.has(String(row.user))).map((row) => String(row.user));
  const teachers = new Set(idsOf("teacher").filter((id) => !managers.has(id)));
  const students = new Set(idsOf("student").filter((id) => !managers.has(id) && !teachers.has(id)));
  return { manager: managers.size, teacher: teachers.size, student: students.size };
};

export const getAiUsageLimitSummary = async (academyId) => {
  const academy = await loadAcademyForAi(academyId);
  if (!academy) return null;
  const { User, Registration } = await import("../models/index.js");
  const [users, registrations] = await Promise.all([
    User(academyId).find({ isActive: { $ne: false }, auth: { $ne: "owner" } }).select("auth schools").lean(),
    Registration(academyId).find({ isActivated: true }).select("user role").lean(),
  ]);
  const { tokenLimit } = normalizePlans(academy).ctrl;
  return {
    limits: readAiUsageLimits(academy),
    counts: countAltRoles(users, registrations),
    monthlyLimitAlts: academy.aiKeySource === "platform" && tokenLimit != null ? tokenLimit / TOKENS_PER_ALT : null,
    altRate: altRateOf(academy.aiModel),
  };
};
