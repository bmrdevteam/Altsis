import httpMocks from "node-mocks-http";

jest.mock("@models/User.js");
jest.mock("../../src/_s3/fileBucket.js", () => ({
  fileS3: {
    listObjectsV2: jest.fn(),
    deleteObjects: jest.fn(),
    upload: jest.fn(),
    getObject: jest.fn(),
  },
  fileBucket: "test-bucket",
}));
jest.mock("../../src/models/Academy.js", () => ({
  Academy: { findOne: jest.fn(), find: jest.fn() },
}));

import { User } from "@models/User.js";
import { Academy } from "../../src/models/Academy.js";
import * as users from "@controllers/users.js";
import * as academies from "../../src/controllers/academies.js";
import {
  canManageAcademy,
  isWithinAcademyScope,
  requireAcademyParamScope,
  resolveTargetAcademy,
} from "../../src/utils/academyScope.js";

const owner = { auth: "owner", academyId: "root" };
const adminA = { auth: "admin", academyId: "academy-a" };
const managerA = { auth: "manager", academyId: "academy-a" };
const memberA = { auth: "member", academyId: "academy-a" };
const hasAcademyDb = (id) => ["root", "academy-a", "academy-b"].includes(id);

describe("resolveTargetAcademy", () => {
  test("값이 없으면 자기 아카데미", () => {
    expect(resolveTargetAcademy(adminA, undefined, { hasAcademyDb })).toEqual({
      academyId: "academy-a",
    });
  });
  test("자기 아카데미를 적으면 그대로", () => {
    expect(resolveTargetAcademy(adminA, "academy-a", { hasAcademyDb })).toEqual({
      academyId: "academy-a",
    });
  });
  test.each([adminA, managerA, memberA])(
    "소유자가 아니면 다른 아카데미는 403 (%o)",
    (user) => {
      expect(resolveTargetAcademy(user, "academy-b", { hasAcademyDb })).toMatchObject({
        status: 403,
      });
    }
  );
  test("소유자는 연결된 아카데미만", () => {
    expect(resolveTargetAcademy(owner, "academy-b", { hasAcademyDb })).toEqual({
      academyId: "academy-b",
    });
    expect(resolveTargetAcademy(owner, "nope", { hasAcademyDb })).toMatchObject({
      status: 404,
    });
  });
  test.each([[{ $ne: null }], [["academy-b"]], [""], [null]])(
    "문자열이 아닌 값은 400 (%p)",
    (value) => {
      expect(resolveTargetAcademy(owner, value, { hasAcademyDb })).toMatchObject({
        status: 400,
      });
    }
  );
});

describe("isWithinAcademyScope / canManageAcademy", () => {
  test("소유자는 어디든, 나머지는 자기 아카데미만", () => {
    expect(isWithinAcademyScope(owner, "academy-b")).toBe(true);
    expect(isWithinAcademyScope(adminA, "academy-a")).toBe(true);
    expect(isWithinAcademyScope(adminA, "academy-b")).toBe(false);
    expect(isWithinAcademyScope(undefined, "academy-a")).toBe(false);
  });
  test("설정 관리는 소유자와 그 아카데미 관리자만", () => {
    expect(canManageAcademy(owner, "academy-b")).toBe(true);
    expect(canManageAcademy(adminA, "academy-a")).toBe(true);
    expect(canManageAcademy(adminA, "academy-b")).toBe(false);
    expect(canManageAcademy(managerA, "academy-a")).toBe(false);
  });
});

describe("requireAcademyParamScope (router.param)", () => {
  const run = (user, academyId, authenticated = true) => {
    const req = httpMocks.createRequest({ user });
    req.isAuthenticated = () => authenticated;
    const res = httpMocks.createResponse();
    const next = jest.fn();
    requireAcademyParamScope(req, res, next, academyId);
    return { res, next };
  };
  test("다른 아카데미 관리자는 403, 다음 단계로 가지 않는다", () => {
    const { res, next } = run(adminA, "academy-b");
    expect(res._getStatusCode()).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });
  test("자기 아카데미 관리자와 소유자는 통과", () => {
    expect(run(adminA, "academy-a").next).toHaveBeenCalled();
    expect(run(owner, "academy-b").next).toHaveBeenCalled();
  });
  test("로그인하지 않으면 401", () => {
    const { res, next } = run(undefined, "academy-a", false);
    expect(res._getStatusCode()).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });
});

describe("컨트롤러: 관리자가 다른 아카데미를 읽지 못한다", () => {
  beforeEach(() => jest.clearAllMocks());

  test.each([
    ["사용자 목록", users.findUsers, {}],
    ["사용자 한 명", users.findUser, { _id: "000000000000000000000001" }],
  ])("%s: ?academyId=다른 아카데미 → 403, DB를 보지 않는다", async (_l, handler, params) => {
    const req = httpMocks.createRequest({
      user: adminA,
      params,
      query: { academyId: "academy-b" },
    });
    const res = httpMocks.createResponse();
    await handler(req, res);
    expect(res._getStatusCode()).toBe(403);
    expect(User).not.toHaveBeenCalled();
  });

  test("아카데미 목록은 소유자만", async () => {
    const req = httpMocks.createRequest({ user: adminA, query: {} });
    req.isAuthenticated = () => true;
    const res = httpMocks.createResponse();
    await academies.find(req, res);
    expect(res._getStatusCode()).toBe(403);
    expect(Academy.find).not.toHaveBeenCalled();
  });

  test("다른 아카데미 한 곳 조회도 403", async () => {
    const req = httpMocks.createRequest({
      user: adminA,
      query: { academyId: "academy-b" },
    });
    req.isAuthenticated = () => true;
    const res = httpMocks.createResponse();
    await academies.find(req, res);
    expect(res._getStatusCode()).toBe(403);
    expect(Academy.findOne).not.toHaveBeenCalled();
  });

  test("자기 아카데미 조회는 된다", async () => {
    Academy.findOne.mockResolvedValue({ academyId: "academy-a" });
    const req = httpMocks.createRequest({
      user: adminA,
      query: { academyId: "academy-a" },
    });
    req.isAuthenticated = () => true;
    const res = httpMocks.createResponse();
    await academies.find(req, res);
    expect(res._getStatusCode()).toBe(200);
  });
});
