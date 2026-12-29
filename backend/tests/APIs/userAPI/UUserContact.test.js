/**
 * 계정 정보 수정(이메일·전화·이름)에 글자가 아닌 값이 오면 저장 전에 400으로 끝난다.
 * 배열이 형식 검사를 통과하던 때에는 save()가 실패하고, 그 실패가 프로세스를 끝냈다(2026-12-21 점검).
 */
import httpMocks from "node-mocks-http";

jest.mock("@models/User.js");
import * as users from "@controllers/users.js";
import { User } from "@models/User.js";

const me = { _id: "65f000000000000000000001", auth: "member", academyId: "acad" };

const call = async (handler, body) => {
  const req = httpMocks.createRequest({
    method: "PUT",
    params: { _id: me._id },
    body,
    user: { ...me, _id: { toString: () => me._id } },
  });
  const res = httpMocks.createResponse();
  await handler(req, res);
  return res;
};

describe("PUT /users/:_id/(email|tel|userName) 값 형식", () => {
  test.each([
    ["updateEmail", "email", ["a@b.co"]],
    ["updateEmail", "email", { $ne: null }],
    ["updateTel", "tel", ["010-1234-5678"]],
    ["updateUserName", "userName", ["홍길동"]],
    ["updateUserName", "userName", 12345],
  ])("%s: %s=%p 는 400이고 사용자를 읽지 않는다", async (handler, field, value) => {
    const res = await call(users[handler], { [field]: value });
    expect(res._getStatusCode()).toBe(400);
    expect(res._getData().message).toBe(`${field.toUpperCase()}_INVALID`);
    expect(User).not.toHaveBeenCalled();
  });
});
