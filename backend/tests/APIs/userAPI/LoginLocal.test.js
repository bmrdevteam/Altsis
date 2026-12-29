/**
 * LoginLocal API: 입력 형식 확인
 */
import httpMocks from "node-mocks-http";

jest.mock("passport", () => ({ authenticate: jest.fn() }));
jest.mock("@models/User.js");
import passport from "passport";
import * as users from "@controllers/users.js";

const call = async (body) => {
  const req = httpMocks.createRequest({ method: "POST", body });
  const res = httpMocks.createResponse();
  await users.loginLocal(req, res);
  return res;
};

describe("POST /users/login/local 입력 확인", () => {
  test.each([["academyId"], ["userId"], ["password"]])(
    "%s가 없으면 400 *_REQUIRED",
    async (field) => {
      const body = { academyId: "acad", userId: "teacher01", password: "pw!12345" };
      delete body[field];
      const res = await call(body);
      expect(res._getStatusCode()).toBe(400);
      expect(res._getData().message).toBe(`${field.toUpperCase()}_REQUIRED`);
      expect(passport.authenticate).not.toHaveBeenCalled();
    }
  );

  test.each([
    ["password", null],
    ["password", ""],
    ["password", 0],
    ["password", { $ne: null }],
    ["userId", { $ne: null }],
    ["userId", ["teacher01"]],
    ["academyId", { $gt: "" }],
  ])("%s=%p 는 400 *_INVALID, 인증을 시도하지 않는다", async (field, value) => {
    const body = { academyId: "acad", userId: "teacher01", password: "pw!12345" };
    body[field] = value;
    const res = await call(body);
    expect(res._getStatusCode()).toBe(400);
    expect(res._getData().message).toBe(`${field.toUpperCase()}_INVALID`);
    expect(passport.authenticate).not.toHaveBeenCalled();
  });
});
