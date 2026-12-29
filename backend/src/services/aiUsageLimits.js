/**
 * 아카데미 사용자별 일일 Alt 한도(aiUsageLimits). 화면(학교 관리 > AI)과 Alter 설정 바꾸기가 같은 규칙을 쓴다(#966).
 * 아카데미 하나에 하나뿐인 값이라, 어느 학교 AI 탭에서 바꿔도 아카데미 모든 사용자에게 적용된다.
 *
 * 한도는 역할(관리자·교사·학생)마다 두고, 필요한 사람은 따로 정한다(users). 역할별 값을 아직 저장하지 않은
 * 아카데미는 예전 한 값(dailyUserAlts)을 모든 역할에 쓴다.
 */

import { TOKENS_PER_ALT } from "../constants/aiAltRates.js";
import { hasAnySchoolManagerRole } from "../utils/schoolManager.js";

export const ALT_LIMIT_ROLES = Object.freeze(["manager", "teacher", "student"]);
const MAX_USER_LIMITS = 500;

/**
 * 한도를 바꿀 수 있는 사람: 소유자, 자기 아카데미의 관리자, 어느 학교든 학교 관리자(레거시 manager 포함).
 * 이 값은 학교 관리의 AI 탭에 있어 그 탭을 여는 사람과 같아야 한다. 예전에는 계정 등급(auth)만 보아,
 * 학교 역할로 관리자가 된 사람은 탭이 열리는데 한도만 권한 없음이 되었다.
 */
export const canManageAiUsageLimits = (user, academyId) => {
  if (user?.auth === "owner") return true;
  if (user?.auth !== "manager" && !hasAnySchoolManagerRole(user)) return false;
  return String(user?.academyId || "") === String(academyId || "");
};

const altsOf = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(Math.max(0, n) * 10000) / 10000 : 0;
};

/** 옛 한 값(더 옛날에는 monthlyUserTokens) */
const singleAlts = ({ dailyUserAlts, monthlyUserTokens } = {}) =>
  altsOf(dailyUserAlts ?? Number(monthlyUserTokens || 0) / TOKENS_PER_ALT);

/**
 * 지금 값. 역할별 값이 없으면 한 값을 모든 역할에 쓴다.
 * @returns {{ enabled: boolean, dailyUserAlts: number, roles: { manager: number, teacher: number, student: number }, users: Array<{ user: string, userId: string, userName: string, dailyAlts: number }> }}
 */
export const readAiUsageLimits = (academy) => {
  const limits = academy?.aiUsageLimits || {};
  const single = singleAlts(limits);
  return {
    enabled: !!limits.enabled,
    dailyUserAlts: single,
    roles: Object.fromEntries(ALT_LIMIT_ROLES.map((role) => [role, altsOf(limits.roles?.[role]) || single])),
    users: (limits.users || []).map((row) => ({
      user: String(row.user || ""),
      userId: String(row.userId || ""),
      userName: String(row.userName || ""),
      dailyAlts: altsOf(row.dailyAlts),
    })),
  };
};

const readUsers = (rows) => {
  if (!Array.isArray(rows) || rows.length > MAX_USER_LIMITS) return null;
  const byUser = new Map();
  for (const row of rows) {
    const dailyAlts = altsOf(row?.dailyAlts);
    if (!/^[0-9a-f]{24}$/i.test(String(row?.user || "")) || !row.userId || !row.userName || dailyAlts <= 0) return null;
    byUser.set(String(row.user), {
      user: String(row.user),
      userId: String(row.userId),
      userName: String(row.userName),
      dailyAlts,
    });
  }
  return [...byUser.values()];
};

/**
 * 저장할 값. 켰는데 한도가 0 이하인 역할이 있으면 error(그 칸 이름).
 * roles 없이 dailyUserAlts만 오면 모든 역할을 그 값으로 바꾼다. users를 보내지 않으면 사람별 값은 그대로 둔다.
 * dailyUserAlts에는 역할별 값 가운데 가장 큰 것을 함께 둔다(역할을 모르는 예전 서버가 더 좁게 막지 않게).
 * @param {object} input
 * @param {object} [academy] 지금 아카데미(보내지 않은 칸을 채운다)
 */
export const normalizeAiUsageLimits = (input = {}, academy = null) => {
  const enabled = !!input?.enabled;
  const was = readAiUsageLimits(academy);
  const single = singleAlts(input);
  const roles = Object.fromEntries(
    ALT_LIMIT_ROLES.map((role) => [role, input?.roles ? altsOf(input.roles[role] ?? was.roles[role]) : single])
  );
  if (enabled && ALT_LIMIT_ROLES.some((role) => roles[role] <= 0)) {
    return { error: input?.roles ? "roles" : "dailyUserAlts" };
  }
  const users = input?.users === undefined ? was.users : readUsers(input.users);
  if (!users) return { error: "users" };
  return { value: { enabled, dailyUserAlts: Math.max(...Object.values(roles)), monthlyUserTokens: 0, roles, users } };
};

/**
 * 한도를 셀 때의 역할. 학교 관리자·아카데미 관리자는 manager, 교사로 등록된 적이 있으면 teacher, 그 밖은 student다.
 * 학기 사이에도 교사가 학생 한도로 떨어지지 않게 지금 학기만 보지 않는다.
 */
export const altLimitRoleOf = async (academyId, user) => {
  if (user?.auth === "owner" || hasAnySchoolManagerRole(user)) return "manager";
  const { Registration } = await import("../models/index.js");
  return (await Registration(academyId).exists({ user: user._id, role: "teacher" })) ? "teacher" : "student";
};

/**
 * 이 사용자의 하루 Alt. 한도를 쓰지 않으면 null.
 * @returns {Promise<number|null>}
 */
export const dailyAltsFor = async (academyId, user, academy, roleOf = altLimitRoleOf) => {
  const limits = readAiUsageLimits(academy);
  if (!limits.enabled) return null;
  const own = limits.users.find((row) => row.user === String(user._id));
  if (own?.dailyAlts > 0) return own.dailyAlts;
  const values = new Set(Object.values(limits.roles));
  const alts = values.size === 1 ? limits.dailyUserAlts : limits.roles[await roleOf(academyId, user)];
  return alts > 0 ? alts : null;
};
