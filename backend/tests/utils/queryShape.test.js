import httpMocks from "node-mocks-http";
import { hasOperatorKey, rejectOperatorQuery } from "../../src/middleware/queryShape.js";

describe("rejectOperatorQuery", () => {
  test.each([
    [{ academyId: { $regex: "^a" } }],
    [{ academyId: { $ne: "x" } }],
    [{ a: { b: [{ $gt: "" }] } }],
    [{ $where: "1" }],
  ])("연산자 키(%p)가 있으면 400", (query) => {
    const req = httpMocks.createRequest({ query });
    const res = httpMocks.createResponse();
    const next = jest.fn();
    rejectOperatorQuery(req, res, next);
    expect(res._getStatusCode()).toBe(400);
    expect(res._getJSONData().code).toBe("INVALID_INPUT");
    expect(next).not.toHaveBeenCalled();
  });

  test.each([[{}], [{ academyId: "byeolmuri" }], [{ ids: ["a", "b"] }], [{ filter: { name: "a$b" } }]])(
    "보통 쿼리(%p)는 통과",
    (query) => {
      const req = httpMocks.createRequest({ query });
      const res = httpMocks.createResponse();
      const next = jest.fn();
      rejectOperatorQuery(req, res, next);
      expect(next).toHaveBeenCalled();
    }
  );

  test("지나치게 깊은 값은 이상한 모양으로 본다", () => {
    let deep = "x";
    for (let i = 0; i < 12; i += 1) deep = { a: deep };
    expect(hasOperatorKey(deep)).toBe(true);
  });
});
