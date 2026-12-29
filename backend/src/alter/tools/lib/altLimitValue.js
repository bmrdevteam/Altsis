/**
 * 「사용자 일일 Alt 한도」 설정의 값(#966). 숫자 하나는 모든 역할의 값이고, 「교사 100, 학생 30」처럼 역할을 적으면 그 역할만 바꾼다.
 * 사람별로 따로 정한 값은 여기서 바꾸지 않는다(화면에서 정한다). 저장 규칙은 화면과 같은 services/aiUsageLimits.js다.
 * 값의 모양: { enabled, dailyUserAlts } 또는 { enabled, roles }(바꿀 역할만). 읽은 값에는 roles가 모두 있다.
 */
import { ALT_LIMIT_ROLES, normalizeAiUsageLimits, readAiUsageLimits } from "../../../services/aiUsageLimits.js";
import { sayJoin } from "../../core/say.js";

const ROLE_WORDS = { 관리자: "manager", 매니저: "manager", 교사: "teacher", 선생님: "teacher", 학생: "student" };
const ONE_VALUE = /^(\d+(?:\.\d+)?)$/;
const ROLE_VALUE = /^(\S+?)\s*[:=]?\s*(\d+(?:\.\d+)?)$/;
const ZERO = "한도는 0보다 커야 합니다. 한도를 없애려면 '끄기'라고 알려 주세요.";

const label = (n) => Number(n).toLocaleString("en-US");

/** text는 숫자 뒤의 단위(Alt·/일)를 뗀 글이다(settingsCatalog.js의 dropAltUnit). */
export const parseAltLimit = (text, off) => {
  if (off) return { value: { enabled: false } };
  // 천 단위 쉼표만 지운다. 역할 사이의 쉼표는 나누는 표시다.
  const raw = String(text ?? "").trim().replace(/(\d),(?=\d{3}(?!\d))/g, "$1");
  const one = raw.match(ONE_VALUE);
  if (one) return Number(one[1]) > 0 ? { value: { enabled: true, dailyUserAlts: Number(one[1]) } } : { error: ZERO };
  const roles = {};
  for (const part of raw.split(/[,·/]/).map((piece) => piece.trim()).filter(Boolean)) {
    const found = part.match(ROLE_VALUE);
    const role = found && Object.hasOwn(ROLE_WORDS, found[1]) ? ROLE_WORDS[found[1]] : null;
    if (!role) return { error: "하루 Alt 수(예: 12000), 역할별 수(예: 교사 100, 학생 30)나 '끄기'로 알려 주세요." };
    if (!(Number(found[2]) > 0)) return { error: ZERO };
    roles[role] = Number(found[2]);
  }
  return Object.keys(roles).length ? { value: { enabled: true, roles } } : { error: "하루 Alt 수(예: 12000)나 '끄기'로 알려 주세요." };
};

export const readAltLimit = (academy) => {
  const { enabled, dailyUserAlts, roles } = readAiUsageLimits(academy);
  return { enabled, dailyUserAlts, roles };
};

/** 모든 역할이 같으면 그 값, 아니면 null */
const singleOf = (value) => {
  if (!value.roles) return value.dailyUserAlts;
  const values = ALT_LIMIT_ROLES.map((role) => value.roles[role]);
  return values.every((n) => n > 0 && n === values[0]) ? values[0] : null;
};

/** 값의 종류(다른 언어 화면용). 바꿀 역할만 든 값은 옮길 틀이 없어 null. */
export const altLimitSay = (value) => {
  const single = singleOf(value);
  if (single != null) return { key: "say.value.altsPerDay", params: { n: label(single) } };
  if (ALT_LIMIT_ROLES.some((role) => value.roles[role] == null)) return null;
  return { key: "say.value.altsByRole", params: Object.fromEntries(ALT_LIMIT_ROLES.map((role) => [role, label(value.roles[role])])) };
};

const ROLE_NAMES = { manager: "관리자", teacher: "교사", student: "학생" };
export const showAltLimit = (value) => {
  if (!value?.enabled) return "꺼짐(한도 없음)";
  const single = singleOf(value);
  if (single != null) return `${label(single)} Alt/일`;
  return `${ALT_LIMIT_ROLES.filter((role) => value.roles[role] != null).map((role) => `${ROLE_NAMES[role]} ${label(value.roles[role])}`).join(" · ")} Alt/일`;
};

/** 끈 상태끼리는 같은 값으로 본다. 역할을 적었으면 적은 역할만 견준다. */
export const sameAltLimit = (a, b) => {
  if (!a?.enabled && !b?.enabled) return true;
  if (Boolean(a?.enabled) !== Boolean(b?.enabled)) return false;
  const at = (value, role) => (value.roles ? value.roles[role] : value.dailyUserAlts);
  return ALT_LIMIT_ROLES.every((role) => at(a, role) == null || at(b, role) == null || Number(at(a, role)) === Number(at(b, role)));
};

export const noteAltLimit = (academy, value) => {
  const was = readAiUsageLimits(academy);
  const scope = "아카데미 하나에 하나뿐인 값이라 모든 학교의 모든 사용자에게 적용됩니다.";
  return value.enabled && !was.enabled ? sayJoin([scope, " 꺼져 있던 사용자별 한도 사용도 켭니다."]) : scope;
};

/** 끄기는 숫자를 남긴다(화면과 같다). */
export const applyAltLimit = async (academy, value) => {
  const input = value.enabled ? value : { enabled: false, roles: {} };
  const limits = normalizeAiUsageLimits(input, academy);
  if (limits.error) {
    const message = "한도는 0보다 커야 합니다.";
    throw Object.assign(new Error(message), { userMessage: message });
  }
  academy.aiUsageLimits = limits.value;
  await academy.save();
};
