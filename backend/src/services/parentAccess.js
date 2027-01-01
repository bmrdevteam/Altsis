/**
 * 학부모 계정의 접근 규칙을 한곳에 둔다(#2363).
 *
 * 조회 API 상당수는 "로그인한 사람 = 학교 구성원"을 가정한다(등록 명단, 학기 조회, 사용자 검색 등).
 * 학부모는 학교 구성원이 아니라 자기 자녀의 정보만 보는 사람이라, 그 가정을 그대로 두면 다른 집
 * 자녀의 정보가 열린다. 그래서 학부모 전용 계정은 여기 허용 목록에 있는 API만 지난다(기본 거부).
 * 허용된 API 안에서 "어느 학생까지"는 각 판정(기록·수강·등록 명단)이 isParentOf로 정한다.
 *
 * 이 파일은 DB를 부르지 않는다(시험이 DB 없이 돈다).
 */

import { hasAnySchoolManagerRole } from "../utils/schoolManager.js";

/** 학기 등록의 역할. 학부모는 학기에 등록돼야 그 학기의 보드·기록·문서를 본다. */
export const REGISTRATION_ROLES = Object.freeze(["student", "teacher", "parent"]);

/** 학생 한 명에 연결할 수 있는 학부모 수의 상한(잘못된 요청으로 배열이 끝없이 커지지 않게). */
export const MAX_PARENTS_PER_STUDENT = 6;

const OBJECT_ID = /^[0-9a-f]{24}$/i;
const idText = (value) => String(value?._id ?? value ?? "");

/**
 * 계정 등급이나 소속으로 이미 학교를 운영하는 사람인지. 이런 계정은 학부모 전용이 될 수 없다.
 * 학기 등록만 보고 정하면, 자녀의 학부모로 등록된 관리자가 관리 API에서 통째로 잠긴다.
 */
const STAFF_AUTHS = ["owner", "admin", "manager"];
const isSchoolStaffAccount = (user) => STAFF_AUTHS.includes(user?.auth) || hasAnySchoolManagerRole(user);

/**
 * 학부모 전용 계정인지. 교사이면서 학부모인 사람은 전용 계정이 아니다(학교 구성원이므로 제한하지 않고,
 * 자녀 연결로 학부모 경로만 더 얻는다). 관리자도 같다.
 * 저장된 표시(isParent)만 믿지 않고 지금 등급을 함께 본다: 표시가 붙은 뒤 관리자가 된 계정도 바로 풀린다.
 */
export const isParentAccount = (user) => user?.isParent === true && !isSchoolStaffAccount(user);

/** 학부모 전용이 아닌 계정만 찾는 DB 조건. isParentAccount와 같은 규칙이다. */
export const NOT_PARENT_ACCOUNT = Object.freeze({
  $or: [{ isParent: { $ne: true } }, { auth: { $in: STAFF_AUTHS } }, { "schools.schoolAuth": "manager" }],
});

/**
 * 계정을 만들 때의 학부모 전용 표시.
 * 학기에 학부모로 등록되기 전까지 일반 계정으로 열려 있는 틈을 없애려고, 만들 때부터 표시한다.
 * 학부모 전용은 멤버 등급에만 붙는다(매니저·관리자는 학교 구성원이다).
 * @param {{ isParent?: unknown, auth?: string }} input
 * @returns {{ ok: true, isParent: boolean } | { ok: false }}
 */
export const parentAccountOnCreate = ({ isParent, auth }) => {
  if (isParent === undefined || isParent === false) return { ok: true, isParent: false };
  if (isParent !== true) return { ok: false };
  return auth === "member" ? { ok: true, isParent: true } : { ok: false };
};

/** 그 학생 등록에 내가 학부모로 연결돼 있는지. 담임의 isHomeroomOf와 같은 자리다. */
export const isParentOf = (studentReg, userId) => {
  const me = idText(userId);
  if (!me || !Array.isArray(studentReg?.parents)) return false;
  return studentReg.parents.some((parent) => idText(parent?.user) === me);
};

/**
 * 요청 본문의 학부모 목록을 사용자 _id 문자열 배열로 읽는다.
 * @param {unknown} value
 * @returns {string[]|null} 모양이 틀리면 null
 */
export const normalizeParentIds = (value) => {
  if (!Array.isArray(value)) return null;
  const ids = [...new Set(value.map((item) => idText(item)))];
  if (ids.length > MAX_PARENTS_PER_STUDENT) return null;
  return ids.every((id) => OBJECT_ID.test(id)) ? ids : null;
};

/** 사용자 문서를 학생 등록의 parents 항목으로 바꾼다. */
export const toParentEntries = (users) =>
  (users || []).map((user) => ({
    user: user._id,
    userId: user.userId,
    userName: user.userName,
  }));

/**
 * 등록 기록에 따라 학부모 전용 계정이어야 하는지.
 * 학부모 등록만 있으면 전용 계정이고, 교사·학생 등록이 하나라도 있으면 아니다. 등록이 없으면 지금 값을 둔다.
 * 관리자(아카데미·학교)는 등록과 상관없이 전용 계정이 아니다.
 * @param {string[]} roles 그 사용자의 모든 학기 등록 역할
 * @param {{ isParent?: boolean, auth?: string, schools?: object[] }} user 지금 계정
 */
export const parentAccountFromRoles = (roles, user = {}) => {
  if (isSchoolStaffAccount(user)) return false;
  const list = roles || [];
  if (list.length === 0) return user?.isParent === true;
  return list.every((role) => role === "parent");
};

/** 학부모에게 보이는 등록의 DB 조건: 자기 등록과 자녀의 등록(항목은 services/registrationAccess.js). */
export const parentRegistrationScope = (userId) => ({
  $or: [{ user: userId }, { "parents.user": userId }],
});

const READ = Object.freeze(["GET"]);
const ANY = Object.freeze(["GET", "POST", "PUT", "PATCH", "DELETE"]);

/**
 * 영역(라우터) 단위 허용 목록. 여기 없는 영역은 학부모에게 닫혀 있다
 * (ai, alt-apps, attendances, goals, memos, oauth, platform, sites, test).
 * 보드 쪽 영역은 각 API가 보드 멤버십을 따로 확인한다.
 */
const SECTION_METHODS = Object.freeze({
  academies: READ,
  schools: READ,
  seasons: READ,
  registrations: READ,
  archives: READ,
  forms: READ,
  enrollments: READ,
  // 문서: 자녀의 실시간 보기·발급본·신청 내역을 읽기만 한다(발급·신청은 하지 않는다).
  docs: READ,
  "doc-issues": READ,
  "doc-requests": READ,
  // 일정·알림(리마인더)은 자기 것만 다룬다. 남의 일정 조회는 controllers/calendarEvents.find가 자녀로 좁힌다.
  "calendar-events": ANY,
  reminders: ANY,
  notes: ANY,
  "calendar-settings": ANY,
  "user-calendars": ANY,
  notifications: ANY,
  "theme-settings": ANY,
  // 자료 드라이브: 읽을 수 있는 보드의 자료만 본다. 내 자료가 없는 것은 services/drive/access.js가 정한다.
  drive: READ,
  // 드라이브 「받은 파일」과 활동의 「불러오기」: 읽을 수 있는 보드·참여한 방의 파일과 내가 낸 응답만(services/materialScope.js).
  // 지우기는 내가 올린 파일만 된다(services/materials.js hideMaterialFile).
  materials: ["GET", "DELETE"],
  boards: ANY,
  "board-favorites": ANY,
  posts: ANY,
  comments: ANY,
  "survey-responses": ANY,
  "alt-forms": ANY,
  "alt-form-favorites": ANY,
  "alt-sheet-rows": ANY,
  "quiz-exams": ANY,
});

/** 영역 일부만 여는 규칙. self: 주소의 사용자 _id가 나일 때만. */
const PATH_RULES = Object.freeze([
  { methods: READ, pattern: /^\/users\/current$/ },
  { methods: READ, pattern: /^\/users\/logout$/ },
  { methods: ["PUT"], pattern: /^\/users\/(profile|locale)$/ },
  { methods: READ, pattern: /^\/users\/[^/]+\/profile$/ },
  { methods: ["PUT"], pattern: /^\/users\/([^/]+)\/(password|email|tel)$/, self: true },
  // 채팅은 보드 채팅만. 보드 채팅방 목록 말고는 일반 채팅 API를 열지 않는다(방 만들기·사용자 검색 포함).
  { methods: READ, pattern: /^\/chats\/board-rooms$/ },
  { methods: READ, pattern: /^\/files\/(archive|document)\/signed$/ },
  // 양식 첨부의 내용. 볼 수 있는 범위는 위의 document/signed와 같다.
  { methods: READ, pattern: /^\/files\/document\/body$/ },
  { methods: ["POST"], pattern: /^\/files\/form$/ },
  // 외부 공유 링크: 로그인하지 않은 사람도 여는 주소다. 링크를 켜고 끄는 길은 열지 않는다.
  { methods: READ, pattern: /^\/shares\/open\// },
  // 계정 없이 내는 링크와 접수증(services/guest). 마찬가지로 링크를 켜고 끄는 길은 열지 않는다.
  { methods: ["GET", "POST", "PUT", "DELETE"], pattern: /^\/guests\/(open|receipt)\// },
]);

export const PARENT_DENIED = Object.freeze({
  NOT_ALLOWED: "PARENT_NOT_ALLOWED",
  COURSES_CLOSED: "PARENT_COURSES_CLOSED",
});

/**
 * 학부모 전용 계정이 이 API를 부를 수 있는지.
 * @param {{ method: string, path: string, userId: unknown, coursesOpen?: boolean }} args
 *   path: "/api" 뒤의 주소(쿼리 없이), coursesOpen: 학교의 「수업 목록」 스위치
 * @returns {{ ok: true } | { ok: false, code: string } | { ok: false, pending: "courses" }}
 *   pending: 학교 설정(coursesOpen)을 읽어 다시 부른다.
 */
export const decideParentApi = ({ method, path, userId, coursesOpen }) => {
  const verb = String(method || "").toUpperCase();
  if (verb === "OPTIONS" || verb === "HEAD") return { ok: true };
  const cleanPath = `/${String(path || "").replace(/^\/+/, "").replace(/\/+$/, "")}`;
  const section = cleanPath.split("/")[1] || "";

  if (section === "syllabuses") {
    if (verb !== "GET") return { ok: false, code: PARENT_DENIED.NOT_ALLOWED };
    if (coursesOpen === undefined) return { ok: false, pending: "courses" };
    return coursesOpen ? { ok: true } : { ok: false, code: PARENT_DENIED.COURSES_CLOSED };
  }

  if (Object.hasOwn(SECTION_METHODS, section)) {
    return SECTION_METHODS[section].includes(verb)
      ? { ok: true }
      : { ok: false, code: PARENT_DENIED.NOT_ALLOWED };
  }

  for (const rule of PATH_RULES) {
    if (!rule.methods.includes(verb)) continue;
    const match = rule.pattern.exec(cleanPath);
    if (!match) continue;
    if (rule.self && match[1] !== idText(userId)) continue;
    return { ok: true };
  }
  return { ok: false, code: PARENT_DENIED.NOT_ALLOWED };
};

/** 학교의 「수업 목록」 스위치. 값이 없으면 열림(기본). */
export const parentCoursesOpen = (school) => school?.parentAccess?.courses !== false;
