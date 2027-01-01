/**
 * 학부모 계정 접근 규칙(#2363). 허용 목록은 기본 거부라, 열려야 하는 것과 닫혀야 하는 것을 둘 다 본다.
 */
import {
  MAX_PARENTS_PER_STUDENT,
  PARENT_DENIED,
  decideParentApi,
  isParentAccount,
  isParentOf,
  normalizeParentIds,
  parentAccountFromRoles,
  parentAccountOnCreate,
  parentCoursesOpen,
  parentRegistrationScope,
  toParentEntries,
} from "../../src/services/parentAccess.js";
import { decideArchiveEdit, decideArchiveView } from "../../src/services/archiveAuthority.js";
import { decideEnrollmentListAccess } from "../../src/services/enrollmentAccess.js";
import { isBoardMember, isBoardWriter } from "../../src/services/boards.js";
import { hasFormViewPermission, readPermissionView } from "../../src/services/printForms.js";

const ME = "64b000000000000000000001";
const OTHER = "64b000000000000000000002";
const child = { _id: "r1", user: "u-child", parents: [{ user: ME, userId: "p1", userName: "김영수" }] };
const stranger = { _id: "r2", user: "u-other", parents: [{ user: OTHER }] };

const api = (method, path, extra = {}) => decideParentApi({ method, path, userId: ME, ...extra });

describe("학부모 전용 계정 여부", () => {
  test("표시가 참일 때만 전용 계정", () => {
    expect(isParentAccount({ isParent: true })).toBe(true);
    expect(isParentAccount({ isParent: false })).toBe(false);
    expect(isParentAccount({})).toBe(false);
    expect(isParentAccount(null)).toBe(false);
  });

  test("표시가 남아 있어도 관리자는 전용 계정이 아니다", () => {
    const manages = [{ school: "s1", schoolAuth: "manager" }];
    expect(isParentAccount({ isParent: true, auth: "admin" })).toBe(false);
    expect(isParentAccount({ isParent: true, auth: "manager" })).toBe(false);
    expect(isParentAccount({ isParent: true, auth: "member", schools: manages })).toBe(false);
    expect(isParentAccount({ isParent: true, auth: "member", schools: [{ school: "s1", schoolAuth: "member" }] })).toBe(true);
  });

  test("관리자는 학부모 등록만 있어도 전용 계정이 되지 않는다", () => {
    expect(parentAccountFromRoles(["parent"], { auth: "admin" })).toBe(false);
    expect(parentAccountFromRoles(["parent"], { auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] })).toBe(false);
    expect(parentAccountFromRoles(["parent"], { auth: "member", schools: [] })).toBe(true);
  });

  test("등록 역할로 정한다: 학부모 등록만 있으면 전용, 교사·학생 등록이 섞이면 아니다", () => {
    expect(parentAccountFromRoles(["parent"])).toBe(true);
    expect(parentAccountFromRoles(["parent", "parent"])).toBe(true);
    expect(parentAccountFromRoles(["parent", "teacher"])).toBe(false);
    expect(parentAccountFromRoles(["student"], { isParent: true })).toBe(false);
  });

  test("만들 때 표시: 멤버 등급에만 붙고, 값이 없으면 일반 계정", () => {
    expect(parentAccountOnCreate({ isParent: true, auth: "member" })).toEqual({ ok: true, isParent: true });
    expect(parentAccountOnCreate({ auth: "member" })).toEqual({ ok: true, isParent: false });
    expect(parentAccountOnCreate({ isParent: false, auth: "admin" })).toEqual({ ok: true, isParent: false });
    expect(parentAccountOnCreate({ isParent: true, auth: "manager" })).toEqual({ ok: false });
    expect(parentAccountOnCreate({ isParent: true, auth: "admin" })).toEqual({ ok: false });
    expect(parentAccountOnCreate({ isParent: "true", auth: "member" })).toEqual({ ok: false });
  });

  test("만들 때 붙인 표시는 학기 등록 전까지 유지되고, 교사·학생으로 등록되면 풀린다", () => {
    expect(parentAccountFromRoles([], { isParent: true })).toBe(true);
    expect(parentAccountFromRoles(["parent"], { isParent: true })).toBe(true);
    expect(parentAccountFromRoles(["teacher"], { isParent: true })).toBe(false);
  });

  test("등록이 없으면 지금 값을 둔다", () => {
    expect(parentAccountFromRoles([], { isParent: true })).toBe(true);
    expect(parentAccountFromRoles([], { isParent: false })).toBe(false);
    expect(parentAccountFromRoles(undefined)).toBe(false);
  });
});

describe("자녀 연결", () => {
  test("학생 등록의 parents에 내가 있을 때만", () => {
    expect(isParentOf(child, ME)).toBe(true);
    expect(isParentOf(stranger, ME)).toBe(false);
    expect(isParentOf({ user: "u" }, ME)).toBe(false);
    expect(isParentOf(null, ME)).toBe(false);
    expect(isParentOf(child, "")).toBe(false);
  });

  test("등록 명단의 DB 조건: 내 등록이거나 내가 학부모인 등록", () => {
    expect(parentRegistrationScope(ME)).toEqual({ $or: [{ user: ME }, { "parents.user": ME }] });
  });

  test("요청의 학부모 목록: 중복은 합치고, 모양이 틀리거나 너무 많으면 거부", () => {
    expect(normalizeParentIds([ME, ME, OTHER])).toEqual([ME, OTHER]);
    expect(normalizeParentIds([])).toEqual([]);
    expect(normalizeParentIds("x")).toBeNull();
    expect(normalizeParentIds(["not-an-id"])).toBeNull();
    expect(normalizeParentIds([{ $ne: null }])).toBeNull();
    const many = Array.from({ length: MAX_PARENTS_PER_STUDENT + 1 }, (_, i) => `64b0000000000000000000${10 + i}`);
    expect(normalizeParentIds(many)).toBeNull();
  });

  test("사용자 문서를 parents 항목으로", () => {
    expect(toParentEntries([{ _id: ME, userId: "p1", userName: "김영수", email: "x@y.z" }])).toEqual([
      { user: ME, userId: "p1", userName: "김영수" },
    ]);
  });
});

describe("API 허용 목록", () => {
  test.each([
    ["GET", "/users/current"],
    ["GET", "/schools/abc"],
    ["GET", "/seasons/abc"],
    ["GET", "/registrations"],
    ["GET", "/archives"],
    ["GET", "/forms"],
    ["GET", "/enrollments/evaluation"],
    ["GET", "/docs/data"],
    ["GET", "/doc-issues"],
    ["GET", "/doc-issues/i1/file"],
    ["GET", "/doc-requests"],
    ["GET", "/calendar-events"],
    ["POST", "/calendar-events"],
    ["GET", "/reminders/upcoming"],
    ["POST", "/posts"],
    ["POST", "/boards/b1/chat/messages"],
    ["PUT", "/comments/c1"],
    ["GET", "/chats/board-rooms"],
    ["GET", "/files/archive/signed"],
    ["PUT", `/users/${ME}/password`],
    ["PUT", "/users/locale"],
    ["GET", "/files/document/body"],
    ["GET", "/quiz-exams/f1"],
    ["POST", "/quiz-exams/f1/start"],
    ["PUT", "/quiz-exams/f1/answers"],
    ["GET", "/materials"],
    ["GET", "/materials/responses"],
    ["GET", "/materials/files/signed"],
    ["OPTIONS", "/users"],
  ])("열림: %s %s", (method, path) => {
    expect(api(method, path)).toEqual({ ok: true });
  });

  test.each([
    ["GET", "/users"],
    ["GET", `/users/${OTHER}`],
    ["PUT", `/users/${OTHER}/password`],
    ["PUT", `/users/${ME}/auth`],
    ["POST", "/chats/rooms"],
    ["GET", "/chats/users"],
    ["GET", "/chats/rooms"],
    ["POST", "/registrations"],
    ["PUT", "/archives/a1"],
    ["POST", "/enrollments"],
    ["POST", "/doc-requests"],
    ["POST", "/doc-issues"],
    ["PUT", "/doc-issues/i1/revoke"],
    ["GET", "/doc-settings"],
    ["POST", "/doc-settings/signs"],
    ["PUT", "/doc-requests/r1/approval"],
    ["PUT", "/enrollments/e1/evaluation"],
    ["POST", "/files/archive"],
    ["POST", "/files/document-read"],
    ["POST", "/materials"],
    ["GET", "/attendances"],
    ["GET", "/ai/chat"],
    ["GET", "/goals"],
    ["GET", "/memos"],
    ["PUT", "/schools/s1/features"],
    ["GET", "/unknown-area"],
    ["GET", "/"],
  ])("닫힘: %s %s", (method, path) => {
    expect(api(method, path)).toEqual({ ok: false, code: PARENT_DENIED.NOT_ALLOWED });
  });

  test("끝의 빗금·소문자 메서드도 같은 규칙으로 읽는다", () => {
    expect(api("get", "/users/current/")).toEqual({ ok: true });
    expect(api("post", "/chats/rooms/")).toEqual({ ok: false, code: PARENT_DENIED.NOT_ALLOWED });
  });

  test("수업 목록은 학교 스위치를 읽은 뒤 정한다", () => {
    expect(api("GET", "/syllabuses")).toEqual({ ok: false, pending: "courses" });
    expect(api("GET", "/syllabuses", { coursesOpen: true })).toEqual({ ok: true });
    expect(api("GET", "/syllabuses", { coursesOpen: false })).toEqual({
      ok: false,
      code: PARENT_DENIED.COURSES_CLOSED,
    });
    expect(api("POST", "/syllabuses", { coursesOpen: true })).toEqual({
      ok: false,
      code: PARENT_DENIED.NOT_ALLOWED,
    });
  });

  test("스위치 값이 없으면 열림", () => {
    expect(parentCoursesOpen({})).toBe(true);
    expect(parentCoursesOpen({ parentAccess: { courses: true } })).toBe(true);
    expect(parentCoursesOpen({ parentAccess: { courses: false } })).toBe(false);
  });
});

describe("기록: 학부모는 조회 권한이 있는 항목만, 자녀 것만, 보기만", () => {
  const open = { label: "인적 사항", authParent: "view" };
  const closed = { label: "상담 기록", authTeacher: "viewAndEditMyStudents" };

  test("권한이 있는 항목 + 내 자녀", () => {
    expect(decideArchiveView(open, { userId: ME, studentReg: child })).toEqual({ ok: true, path: "parent" });
  });

  test("권한이 있는 항목이어도 남의 자녀는 못 본다", () => {
    expect(decideArchiveView(open, { userId: ME, studentReg: stranger }).ok).toBe(false);
  });

  test("권한이 없는 항목은 내 자녀여도 못 본다", () => {
    expect(decideArchiveView(closed, { userId: ME, studentReg: child }).ok).toBe(false);
  });

  test("쓰기에는 학부모 길이 없다", () => {
    expect(decideArchiveEdit(open, { userId: ME, studentReg: child }).ok).toBe(false);
  });

  test("전에 담임이었어도 학부모 전용 계정에는 교사 길이 없다", () => {
    const item = { label: "상담", authTeacher: "viewAndEditMyStudents" };
    const facts = { userId: ME, studentReg: { _id: "r2", user: "u-old", teacher: ME, parents: [] } };
    expect(decideArchiveView(item, facts)).toEqual({ ok: true, path: "teacherMine" });
    expect(decideArchiveView(item, { ...facts, parentAccount: true }).ok).toBe(false);
    expect(decideArchiveEdit(item, { ...facts, parentAccount: true }).ok).toBe(false);
  });
});

describe("수강: 학부모는 자녀의 수강만", () => {
  const user = { _id: ME, schools: [] };
  const season = { school: "s1" };

  test("자녀의 수강은 읽는다", () => {
    const access = decideEnrollmentListAccess({
      user,
      query: { season: "se1", student: "u-child" },
      season,
      parentOfStudent: true,
    });
    expect(access.ok).toBe(true);
  });

  test("남의 수강·수업 명단·학기 전체는 읽지 못한다", () => {
    expect(decideEnrollmentListAccess({ user, query: { season: "se1", student: "u-other" }, season }).ok).toBe(false);
    expect(
      decideEnrollmentListAccess({
        user,
        query: { syllabus: "sy1" },
        syllabus: { school: "s1", season: "se1", teachers: [] },
        parentOfStudent: true,
      }).ok
    ).toBe(false);
    expect(decideEnrollmentListAccess({ user, query: { season: "se1" }, season, parentOfStudent: true }).ok).toBe(false);
  });
});

describe("보드: 학부모 그룹이 켜진 보드만", () => {
  const parent = { _id: ME, userId: "p1", auth: "member", isParent: true, schools: [{ schoolId: "school1" }] };
  const board = (members, writers) => ({
    scope: "school",
    schoolId: "school1",
    isDefault: false,
    members,
    writers,
  });
  const groups = (g) => ({ groups: { manager: false, teacher: false, student: false, parent: false, ...g }, users: [] });

  test("학부모 그룹이 켜져 있으면 멤버", () => {
    expect(isBoardMember(board(groups({ parent: true })), parent, "parent")).toBe(true);
  });

  test("교사·학생 그룹만 켠 보드는 학부모에게 닫혀 있다", () => {
    expect(isBoardMember(board(groups({ teacher: true, student: true })), parent, "parent")).toBe(false);
  });

  test("학기 등록이 없는 학부모도 학교 소속만으로는 들어가지 못한다", () => {
    expect(isBoardMember(board(groups({ teacher: true, student: true })), parent, null)).toBe(false);
  });

  test("쓰기는 작성 그룹에 학부모가 켜져 있을 때만", () => {
    const readOnly = board(groups({ parent: true }), groups({ teacher: true }));
    const writable = board(groups({ parent: true }), groups({ parent: true }));
    expect(isBoardWriter(readOnly, parent, "parent")).toBe(false);
    expect(isBoardWriter(writable, parent, "parent")).toBe(true);
  });
});

describe("양식: 학부모는 학부모 권한을 따른다", () => {
  const parent = { _id: ME, userId: "p1", auth: "member", schools: [] };
  const form = (permissionView) => ({ school: "s1", permissionView });

  test("학부모 권한이 켜진 양식만 열린다", () => {
    expect(hasFormViewPermission(form({ teacher: true, student: false, parent: true, exceptions: [] }), parent, "parent")).toBe(true);
  });

  test("학생에게 열려 있어도 학부모 권한이 꺼져 있으면 닫혀 있다", () => {
    expect(hasFormViewPermission(form({ teacher: true, student: true, parent: false, exceptions: [] }), parent, "parent")).toBe(false);
    expect(hasFormViewPermission(form({ teacher: true, student: true, exceptions: [] }), parent, "parent")).toBe(false);
    expect(hasFormViewPermission(form(undefined), parent, "parent")).toBe(false);
  });

  test("학부모 권한을 켜도 학생에게 열리지는 않는다", () => {
    const student = { _id: OTHER, userId: "s1", auth: "member", schools: [] };
    expect(hasFormViewPermission(form({ teacher: true, student: false, parent: true, exceptions: [] }), student, "student")).toBe(false);
  });

  test("개별 예외가 먼저다", () => {
    const denied = form({ parent: true, exceptions: [{ userId: "p1", isAllowed: false }] });
    expect(hasFormViewPermission(denied, parent, "parent")).toBe(false);
  });

  test("저장된 권한 읽기: 없는 칸은 기본값, 있는 칸은 그대로(한 칸을 고쳐도 다른 칸이 남는다)", () => {
    expect(readPermissionView(undefined)).toEqual({ teacher: true, student: false, parent: false, exceptions: [] });
    const exceptions = [{ userId: "x", isAllowed: true }];
    expect(readPermissionView({ teacher: false, parent: true, exceptions })).toEqual({
      teacher: false,
      student: false,
      parent: true,
      exceptions,
    });
  });
});
