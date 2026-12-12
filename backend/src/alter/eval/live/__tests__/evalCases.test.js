import { listEvalCases } from "../../../../routes/alterEvalCasesHandler.js";

const call = (user, query = {}) => {
  const res = { code: 0, body: null };
  res.status = (c) => ((res.code = c), res);
  res.send = (b) => ((res.body = b), res);
  listEvalCases({ user, query }, res);
  return res;
};

describe("측정 문제 목록", () => {
  test("관리자는 햇살중 문제를 받는다", () => {
    const res = call({ auth: "manager" });
    expect(res.code).toBe(200);
    expect(res.body.cases.length).toBeGreaterThan(5);
    expect(res.body.cases.every((c) => c.id && (c.message || c.turns))).toBe(true);
  });
  test("일반 사용자는 못 받는다", () => {
    expect(call({ auth: "member" }).code).toBe(403);
  });
  test("없는 묶음 이름은 404", () => {
    expect(call({ auth: "admin" }, { set: "constructor" }).code).toBe(404);
  });
});
