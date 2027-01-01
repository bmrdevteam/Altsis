/**
 * 학교 사용자 명단(#1159 P0-2): 이 학교 소속 계정과 한 학기의 등록을 합쳐 이름·아이디·등급·학기 역할·학년·반만 낸다.
 * 연락처·이메일·구글 연결·비밀번호는 읽지 않는다(select에 넣지 않고, 시험 대역이 넘겨도 줄을 새로 만든다).
 * 등급 판정은 policy/schoolUserAccess.js 한 곳이다.
 */

import { REGISTRATION_ROLES } from "../../../services/parentAccess.js";
import { quoteWith } from "../../core/particle.js";
import { schoolLevelOf } from "../../policy/schoolUserAccess.js";

export const SCHOOL_USERS_LIMIT = 100;
export const SCHOOL_USERS_DEFAULT = 50;
const USERS_MAX = 3000;
const USER_FIELDS = "_id userId userName auth isParent schools.school schools.schoolId schools.schoolName schools.schoolAuth";

export const LEVEL_LABEL = Object.freeze({ owner: "소유자", admin: "아카데미 관리자", manager: "학교 관리자", member: "구성원" });
// 학기 역할은 등록 모델의 역할 목록을 따른다(#2611: 학부모 등록을 「미등록」으로 적었다). 목록에 없는 값만 미등록.
const REGISTERED_LABEL = { teacher: "교사", student: "학생", parent: "학부모" };
export const ROLE_LABEL = Object.freeze({ ...Object.fromEntries(REGISTRATION_ROLES.map((role) => [role, REGISTERED_LABEL[role] || role])), none: "미등록" });
export const SEASON_ROLES = Object.freeze([...REGISTRATION_ROLES, "none"]);
const LEVEL_RANK = { owner: 0, admin: 1, manager: 2, member: 3 };
/**
 * 사용자가 말한 등급만 거른다(#1475 41R). 「교사 10명 중 이름에 0이 없는 교사」에 모델이 등급 member를 붙여
 * 구성원 교사 4명만 세고 「4명 중 0명」이라 답했다. 등급 이름의 끝말(관리자·구성원)이 말에 없으면 등급 조건을 버린다.
 * 말을 모르면(시험·예약) 그대로 둔다.
 */
export const levelSaid = (level, message) => {
  const said = String(message || "").replace(/\s+/g, "");
  if (!level || !said) return level || undefined;
  return said.includes(String(LEVEL_LABEL[level] || "").split(" ").pop()) || said.toLowerCase().includes(level) ? level : undefined;
};

const ROLE_RANK = { teacher: 0, student: 1, parent: 2, none: 3 };

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();

/** 이 학교 소속 계정(필드는 명단에 쓰는 것만). 다 읽지 못했으면 partial. */
export const loadSchoolUserRows = async (ctx, schoolId) => {
  const rows = ctx.deps?.loadSchoolUserRows
    ? await ctx.deps.loadSchoolUserRows(schoolId)
    : await (async () => {
        const { User } = await import("../../../models/index.js");
        return User(ctx.academyId).find({ "schools.school": schoolId }).select(USER_FIELDS).limit(USERS_MAX).lean();
      })();
  const list = Array.isArray(rows) ? rows : [];
  return { rows: list, partial: list.length >= USERS_MAX };
};

/** 등급 필터: admin은 아카데미 관리자와 소유자를 함께 본다. */
const levelMatches = (level, wanted) => !wanted || level === wanted || (wanted === "admin" && level === "owner");

/**
 * 계정과 등록을 한 줄씩으로. 명단에 나가는 값은 여기서 고른 것뿐이다.
 * @param {object[]} users 학교 소속 계정
 * @param {object[]} registrations 고른 학기의 등록(없으면 [])
 * exclude는 「이름에 X가 들어가지 않은」 조건이다(#1460). 이름만 본다: 아이디는 이름 조건의 대상이 아니다.
 * @param {{ schoolId: string, otherSchools?: boolean, query?: string, exclude?: string, level?: string, role?: string }} options
 */
/** 학년 값의 숫자 부분(「2학년」「2」 → "2"). 숫자가 없으면 그대로. */
export const gradeKey = (value) => {
  const raw = String(value ?? "").trim();
  return raw.match(/\d+/)?.[0] || raw;
};
const gradeLabel = (grade) => (grade ? (/\d$/.test(grade) ? `${grade}학년` : grade) : "학년 없음");
const groupLabel = (group) => (group ? (/\d$/.test(group) ? `${group}반` : group) : "반 없음");

export const schoolUserRows = (users = [], registrations = [], { schoolId, otherSchools = false, query = "", exclude = "", level = "", role = "", grade = "" } = {}) => {
  const byUser = new Map(registrations.map((row) => [idText(row.user), row]));
  const key = squash(query);
  const without = squash(exclude);
  const rows = [];
  for (const user of users) {
    const reg = byUser.get(idText(user));
    const one = {
      name: String(user.userName || ""),
      id: String(user.userId || ""),
      level: schoolLevelOf(user, schoolId),
      role: REGISTRATION_ROLES.includes(reg?.role) ? reg.role : "none",
      grade: reg?.role === "student" ? String(reg.grade ?? "") : "",
      group: reg?.role === "student" ? String(reg.group ?? "") : "",
      // 학생 선택 표의 담임·부담임 열과 같은 값(#1245). 이름이 등록에 적혀 있다.
      homeroom: reg?.role === "student" ? String(reg.teacherName ?? "") : "",
      subHomeroom: reg?.role === "student" ? String(reg.subTeacherName ?? "") : "",
    };
    if (key && !squash(one.name).includes(key) && !squash(one.id).includes(key)) continue;
    if (without && squash(one.name).includes(without)) continue;
    if (!levelMatches(one.level, level) || (role && one.role !== role)) continue;
    if (grade && (one.role !== "student" || gradeKey(one.grade) !== gradeKey(grade))) continue;
    const others = otherSchools
      ? (user.schools || []).filter((row) => idText(row.school) !== String(schoolId)).map((row) => String(row.schoolName || row.schoolId || "")).filter(Boolean)
      : [];
    rows.push({ ...one, ...(others.length ? { otherSchools: others } : {}) });
  }
  return rows.sort(
    (a, b) =>
      LEVEL_RANK[a.level] - LEVEL_RANK[b.level] ||
      ROLE_RANK[a.role] - ROLE_RANK[b.role] ||
      a.grade.localeCompare(b.grade, "ko", { numeric: true }) ||
      a.group.localeCompare(b.group, "ko", { numeric: true }) ||
      a.name.localeCompare(b.name, "ko")
  );
};

/** 모델에 줄 한 줄: 라벨로 바꾸고 빈 값은 뺀다. */
export const userLine = (row) => ({
  name: row.name,
  id: row.id,
  level: LEVEL_LABEL[row.level],
  role: ROLE_LABEL[row.role],
  ...(row.grade ? { grade: row.grade } : {}),
  ...(row.group ? { group: row.group } : {}),
  ...(row.homeroom ? { homeroom: row.homeroom } : {}),
  ...(row.subHomeroom ? { subHomeroom: row.subHomeroom } : {}),
  ...(row.otherSchools ? { otherSchools: row.otherSchools } : {}),
});

/** 등급별·학기 역할별 인원(거른 전체 기준, 자르기 전). */
export const userCounts = (rows = []) => {
  const level = {};
  const role = {};
  for (const row of rows) {
    level[LEVEL_LABEL[row.level]] = (level[LEVEL_LABEL[row.level]] || 0) + 1;
    role[ROLE_LABEL[row.role]] = (role[ROLE_LABEL[row.role]] || 0) + 1;
  }
  return { level, role };
};

/**
 * 학생의 학년별·반별 인원(거른 전체 기준). 「2학년 몇 명이고 반별로 몇 명」을 모델이 명단에서 세다 틀렸다
 * (2026-12-16 기준선 6회차 ct-grade2-classes: 2학년 26명 = 16 + 10을 20명 = 16 + 4로 답함). 코드가 센다.
 * 학생이 아닌 줄은 세지 않는다.
 */
export const studentCounts = (rows = []) => {
  const grade = {};
  const group = {};
  for (const row of rows) {
    if (row.role !== "student") continue;
    const g = gradeLabel(gradeKey(row.grade));
    grade[g] = (grade[g] || 0) + 1;
    const c = `${g} ${groupLabel(gradeKey(row.group))}`;
    group[c] = (group[c] || 0) + 1;
  }
  const sorted = (obj) => Object.entries(obj).sort(([a], [b]) => a.localeCompare(b, "ko", { numeric: true })).map(([label, n]) => ({ label, n }));
  return { grade: sorted(grade), group: sorted(group) };
};

/** 같은 이름이 여럿이면 아이디로 가리게 한 줄 사실을 만든다. */
export const sameNames = (rows = []) => {
  const byName = new Map();
  for (const row of rows) byName.set(row.name, [...(byName.get(row.name) || []), row.id]);
  return [...byName.entries()].filter(([, ids]) => ids.length > 1).map(([name, ids]) => `${name}(${ids.join(", ")})`);
};

const LEVEL_SCOPE = { admin: "아카데미 관리자", manager: "학교 관리자", member: "구성원" };

/**
 * 결과 머리 문장의 「범위」와 「이름 조건」(#1460).
 * 전에는 「조건에 맞는 사용자 4명 / 학교 전체 49명」이라 적어, 부정 조건을 긍정 이름 조건으로 부른 결과(이름에 0이 든 4명)를
 * 모델이 「조건 충족 4명」으로 읽고 49명을 교사 수로 옮겼다. 등급·역할로 정한 범위의 수와, 그 범위에서 이름 조건에 맞는 수를
 * 한 문장에 함께 적는다. 학교 전체 계정 수는 범위가 학교 전체일 때만 범위로 쓴다.
 */
export const scopeLabel = ({ level = "", role = "", season = "", grade = "" } = {}) => {
  const who = role === "student" ? `${grade ? `${gradeLabel(gradeKey(grade))} ` : ""}학생` : role === "none" ? "미등록 사용자" : ROLE_LABEL[role] || "";
  const rank = LEVEL_SCOPE[level] || "";
  if (!who && !rank) return "학교 사용자";
  const term = role && season ? `${season} ` : "";
  return `${term}${[rank, who].filter(Boolean).join(" 중 ")}`;
};

export const nameCondition = ({ query = "", exclude = "" } = {}) => {
  const has = query ? `이름·아이디에 ${quoteWith(String(query).trim(), "이/가")} 들어` : "";
  const lacks = exclude ? `이름에 ${quoteWith(String(exclude).trim(), "이/가")} 들어가지 않은` : "";
  if (has && lacks) return `${has}가고 ${lacks}`;
  return has ? `${has}간` : lacks;
};

/**
 * 등급(level)으로 뺀 사람이 있으면 그 사실 한 줄(#1475 #1483). 등급은 계정 권한(관리자 여부)이라 교사·학생 역할과 별개인데,
 * 「우리 학교 교사 몇 명」에 모델이 level member를 넣어 관리자 등급 교사 6명을 빼고 「교사 4명」이라 답했다(화면은 교사 10명).
 * 등급만 빼고 같은 역할·이름 조건으로 다시 센 수를 적어, 답이 등급 조건을 밝히거나 역할 기준 수를 말하게 한다.
 */
export const levelLeftFact = (users, registrations, { pick, level = "", role = "", query = "", exclude = "", season = "", cond = "" }) => {
  // 관리자 등급만 묻는 말(「학교 관리자 누구야」)은 그대로 둔다. 역할과 겹치거나 「구성원」으로 거를 때만 본다.
  if (!level || (!role && level !== "member")) return "";
  const scoped = schoolUserRows(users, registrations, { ...pick, level, role });
  const wide = schoolUserRows(users, registrations, { ...pick, role });
  if (wide.length <= scoped.length) return "";
  const kept = new Set(scoped.map((row) => `${row.id}\u0000${row.name}`));
  const left = wide.filter((row) => !kept.has(`${row.id}\u0000${row.name}`));
  const named = Boolean(query || exclude);
  const hits = named ? schoolUserRows(users, registrations, { ...pick, role, query, exclude }).length : 0;
  const scope = scopeLabel({ role, season });
  const names = left.length <= 12 ? `: ${left.map((row) => row.name).join(", ")}` : "";
  const counts = !role && registrations.length ? `(학기 역할: ${Object.entries(userCounts(wide).role).map(([k, v]) => `${k} ${v}명`).join(", ")})` : "";
  return (
    `등급 조건(${LEVEL_SCOPE[level] || LEVEL_LABEL[level]})으로 뺀 ${left.length}명${names}. 등급을 거르지 않으면 ${scope} ${wide.length}명${counts}` +
    `${named ? `, 그중 ${cond} ${hits}명` : ""}. 등급은 계정 권한이라 교사·학생 역할과 별개입니다`
  );
};

/**
 * 학교 관리자만 거를 때 함께 적는 사실: 아카데미 관리자도 이 학교를 관리한다(utils/schoolManager.js와 같은 기준).
 * 「우리 학교 관리자가 누구야」에 따로 지정한 학교 관리자가 없으면 「0명」이라고만 답했다.
 */
export const academyAdminFact = (users, registrations, { pick, level = "", role = "" }) => {
  if (level !== "manager" || role) return "";
  const admins = schoolUserRows(users, registrations, { ...pick, level: "admin" });
  if (!admins.length) return "";
  const names = admins.slice(0, 12).map((row) => row.name).join(", ");
  return `이 학교를 함께 관리하는 아카데미 관리자 ${admins.length}명: ${names}${admins.length > 12 ? " 등" : ""}`;
};
