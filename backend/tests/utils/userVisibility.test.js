import fs from "fs";
import path from "path";
import httpMocks from "node-mocks-http";

jest.mock("@models/User.js");

import { User } from "@models/User.js";
import * as users from "@controllers/users.js";
import {
  userForViewer,
  userListScope,
  usersForViewer,
  userViewLevel,
} from "../../src/utils/userVisibility.js";

const schoolA = "000000000000000000000a0a";
const schoolB = "000000000000000000000b0b";

const membership = (school, schoolAuth) => ({
  school,
  schoolId: `id-${school}`,
  schoolName: `name-${school}`,
  ...(schoolAuth ? { schoolAuth } : {}),
});

const person = (_id, auth, schools, extra = {}) => ({
  _id,
  userId: `u${_id}`,
  userName: `이름${_id}`,
  auth,
  schools,
  email: `${_id}@example.com`,
  tel: "010-0000-0000",
  snsId: { google: `${_id}@gmail.com` },
  profile: `https://img/${_id}`,
  isActive: true,
  academyId: "academy-a",
  workspace: { accessToken: "t", refreshToken: "r" },
  ...extra,
});

const owner = person("o1", "owner", []);
const admin = person("a1", "admin", []);
const managerA = person("m1", "member", [membership(schoolA, "manager")]);
const legacyManagerA = person("m2", "manager", [membership(schoolA)]);
const teacherA = person("t1", "member", [membership(schoolA, "member")]);
const studentA = person("s1", "member", [membership(schoolA, "member")]);
const studentB = person("s2", "member", [membership(schoolB, "member")]);
const studentAB = person("s3", "member", [
  membership(schoolA, "member"),
  membership(schoolB, "member"),
]);

const ACCOUNT_FIELDS = ["email", "tel", "snsId", "auth"];

describe("userViewLevel", () => {
  test("본인은 계정 항목까지", () => {
    expect(userViewLevel(studentA, studentA)).toBe("full");
  });
  test.each([owner, admin])("소유자·아카데미 관리자는 누구든 계정 항목까지 (%#)", (viewer) => {
    expect(userViewLevel(viewer, studentB)).toBe("full");
  });
  test.each([managerA, legacyManagerA])("관리하는 학교 소속은 계정 항목까지 (%#)", (viewer) => {
    expect(userViewLevel(viewer, studentA)).toBe("full");
    expect(userViewLevel(viewer, studentAB)).toBe("full");
  });
  test("학교 관리자라도 다른 학교만 속한 사람은 볼 수 없다", () => {
    expect(userViewLevel(managerA, studentB)).toBeNull();
  });
  test("schoolAuth가 member면 계정 auth가 manager여도 구성원 범위", () => {
    const demoted = person("m3", "manager", [membership(schoolA, "member")]);
    expect(userViewLevel(demoted, studentA)).toBe("directory");
  });
  test("같은 학교 구성원끼리는 고르기 항목만", () => {
    expect(userViewLevel(studentA, teacherA)).toBe("directory");
    expect(userViewLevel(teacherA, studentA)).toBe("directory");
    expect(userViewLevel(studentB, studentAB)).toBe("directory");
  });
  test("같은 학교가 아니면 볼 수 없다", () => {
    expect(userViewLevel(studentA, studentB)).toBeNull();
    expect(userViewLevel(undefined, studentA)).toBeNull();
    expect(userViewLevel(studentA, null)).toBeNull();
  });
});

describe("userForViewer", () => {
  test("어느 범위든 예전 작업공간 토큰과 비밀번호는 보내지 않는다", () => {
    const self = userForViewer(studentA, { ...studentA, password: "hash" });
    expect(self).not.toHaveProperty("workspace");
    expect(self).not.toHaveProperty("password");
    expect(self.email).toBe(studentA.email);
    const managed = userForViewer(admin, studentA);
    expect(managed).not.toHaveProperty("workspace");
    expect(managed.tel).toBe(studentA.tel);
  });

  test("고르기 범위는 이름·아이디·사진·활성·같은 학교 소속만", () => {
    const row = userForViewer(studentB, studentAB);
    expect(Object.keys(row).sort()).toEqual(
      ["_id", "isActive", "profile", "schools", "userId", "userName"].sort()
    );
    for (const key of ACCOUNT_FIELDS) expect(row).not.toHaveProperty(key);
    expect(row.schools).toEqual([
      { school: schoolB, schoolId: `id-${schoolB}`, schoolName: `name-${schoolB}`, schoolAuth: "member" },
    ]);
  });

  test("고르기 범위에서도 그 학교 관리 여부는 schoolAuth로 남는다(보드 초대 후보 표시)", () => {
    expect(userForViewer(studentA, managerA).schools[0].schoolAuth).toBe("manager");
    expect(userForViewer(studentA, legacyManagerA).schools[0].schoolAuth).toBe("manager");
    const adminInA = person("a2", "admin", [membership(schoolA)]);
    expect(userForViewer(studentA, adminInA).schools[0].schoolAuth).toBe("manager");
  });

  test("볼 수 없으면 null, 목록에서는 빠진다", () => {
    expect(userForViewer(studentA, studentB)).toBeNull();
    expect(usersForViewer(studentA, [teacherA, studentB]).map((u) => u._id)).toEqual(["t1"]);
  });

  test("mongoose 문서는 toObject로 풀어 쓴다", () => {
    const doc = { toObject: () => ({ ...studentA }) };
    expect(userForViewer(studentA, doc, "full").email).toBe(studentA.email);
  });
});

describe("userListScope", () => {
  test("아카데미 전체 목록은 소유자·아카데미 관리자만", () => {
    expect(userListScope(admin, undefined)).toEqual({ query: {} });
    expect(userListScope(owner, undefined)).toEqual({ query: {} });
    expect(userListScope(managerA, undefined)).toEqual({ status: 403 });
    expect(userListScope(studentA, undefined)).toEqual({ status: 403 });
  });
  test("학교 목록은 그 학교 소속만 연다", () => {
    expect(userListScope(studentA, schoolA)).toEqual({ query: { "schools.school": schoolA } });
    expect(userListScope(studentA, schoolB)).toEqual({ status: 403 });
    expect(userListScope(admin, schoolB)).toEqual({ query: { "schools.school": schoolB } });
  });
  test("문자열이 아닌 sid는 막는다", () => {
    expect(userListScope(studentA, { $ne: null })).toEqual({ status: 403 });
    expect(userListScope(studentA, [schoolA])).toEqual({ status: 403 });
  });
});

describe("컨트롤러: 사용자 조회 API가 같은 규칙을 쓴다", () => {
  const findReturning = (rows) => {
    const lean = jest.fn().mockResolvedValue(rows);
    const find = jest.fn(() => ({ lean }));
    User.mockReturnValue({ find });
    return find;
  };
  const findByIdReturning = (row) => {
    const lean = jest.fn().mockResolvedValue(row);
    User.mockReturnValue({ findById: jest.fn(() => ({ lean })) });
  };

  beforeEach(() => jest.clearAllMocks());

  test("학생이 학교 목록을 부르면 고르기 항목만 받는다", async () => {
    const find = findReturning([teacherA, managerA, studentA]);
    const req = httpMocks.createRequest({ user: studentA, query: { sid: schoolA } });
    const res = httpMocks.createResponse();
    await users.findUsers(req, res);
    expect(res._getStatusCode()).toBe(200);
    expect(find).toHaveBeenCalledWith({ "schools.school": schoolA });
    const { users: rows } = res._getData();
    expect(rows.map((u) => u.userId)).toEqual(["ut1", "um1", "us1"]);
    const others = rows.filter((u) => u._id !== studentA._id);
    for (const row of others) {
      for (const key of ACCOUNT_FIELDS) expect(row).not.toHaveProperty(key);
    }
  });

  test("학생이 sid 없이 부르면 403, DB를 보지 않는다", async () => {
    const req = httpMocks.createRequest({ user: studentA, query: {} });
    const res = httpMocks.createResponse();
    await users.findUsers(req, res);
    expect(res._getStatusCode()).toBe(403);
    expect(User).not.toHaveBeenCalled();
  });

  test("다른 학교 목록은 403", async () => {
    const req = httpMocks.createRequest({ user: studentA, query: { sid: schoolB } });
    const res = httpMocks.createResponse();
    await users.findUsers(req, res);
    expect(res._getStatusCode()).toBe(403);
    expect(User).not.toHaveBeenCalled();
  });

  test("학교 관리자는 학교 사용자 탭에 필요한 계정 항목까지 받는다", async () => {
    findReturning([studentA]);
    const req = httpMocks.createRequest({ user: managerA, query: { sid: schoolA } });
    const res = httpMocks.createResponse();
    await users.findUsers(req, res);
    const [row] = res._getData().users;
    expect(row.email).toBe(studentA.email);
    expect(row.auth).toBe("member");
    expect(row).not.toHaveProperty("workspace");
  });

  test("학교 사용자 탭 등급: 소속 줄에서 지정된 학교 관리자를 학교 관리자로 적는다(schoolLevel, 2026-12-18)", async () => {
    // 아카데미 관리자는 소속 줄이 member여도 계정 등급이 먼저다.
    findReturning([person("a2", "admin", [membership(schoolA, "member")]), managerA, legacyManagerA, teacherA]);
    const req = httpMocks.createRequest({ user: managerA, query: { sid: schoolA } });
    const res = httpMocks.createResponse();
    await users.findUsers(req, res);
    const levels = Object.fromEntries(res._getData().users.map((u) => [u.userId, [u.auth, u.schoolLevel]]));
    expect(levels).toEqual({
      ua2: ["admin", "admin"],
      um1: ["member", "manager"],
      um2: ["manager", "manager"],
      ut1: ["member", "member"],
    });
  });

  test("고르기 항목에는 schoolLevel을 붙이지 않는다(계정 등급을 넓히지 않게)", async () => {
    findReturning([managerA]);
    const req = httpMocks.createRequest({ user: studentA, query: { sid: schoolA } });
    const res = httpMocks.createResponse();
    await users.findUsers(req, res);
    expect(res._getData().users[0]).not.toHaveProperty("schoolLevel");
  });

  test("화면의 사용자 탭 등급 열은 계정 등급(auth)이 아니라 schoolLevel을 쓴다", () => {
    const tab = fs.readFileSync(
      path.resolve(__dirname, "../../../frontend/src/pages/admin/schools/tab/users/User.tsx"),
      "utf8"
    );
    // 열 이름은 화면 문구 사전으로 옮겨졌다(#2687): 「등급」= admin:c.grade, 「자세히」= admin:c.detail
    const from = tab.indexOf('text: i18n.t("admin:c.grade")');
    const to = tab.indexOf('text: i18n.t("admin:c.detail")');
    expect(from).toBeGreaterThan(-1);
    expect(to).toBeGreaterThan(from);
    const column = tab.slice(from, to);
    expect(column).toMatch(/key: "schoolLevel"/);
    expect(column).not.toMatch(/key: "auth"/);
  });

  test("한 명 조회: 같은 학교 구성원은 고르기 항목, 남은 404", async () => {
    findByIdReturning(teacherA);
    let res = httpMocks.createResponse();
    await users.findUser(
      httpMocks.createRequest({ user: studentA, params: { _id: "t1" }, query: {} }),
      res
    );
    expect(res._getStatusCode()).toBe(200);
    expect(res._getData().user).not.toHaveProperty("email");

    findByIdReturning(studentB);
    res = httpMocks.createResponse();
    await users.findUser(
      httpMocks.createRequest({ user: studentA, params: { _id: "s2" }, query: {} }),
      res
    );
    expect(res._getStatusCode()).toBe(404);
  });
});
