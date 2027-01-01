import { listEvalCases } from "../../../../routes/alterEvalCasesHandler.js";

const manager = { auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] };
const call = (user, query = {}) => {
  const res = { code: 0, body: null };
  res.status = (c) => ((res.code = c), res);
  res.send = (b) => ((res.body = b), res);
  listEvalCases({ user, query }, res);
  return res;
};

describe("측정 문제 목록", () => {
  test("관리자는 햇살중 문제를 받는다", () => {
    const res = call(manager);
    expect(res.code).toBe(200);
    expect(res.body.cases.length).toBeGreaterThan(5);
    expect(res.body.cases.every((c) => c.id && (c.message || c.turns))).toBe(true);
  });
  test("문제마다 id가 겹치지 않고 비용 상한(Alt·도구 단계)이 있다", () => {
    const { cases } = call(manager).body;
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
    for (const c of cases) {
      expect([c.id, Number.isFinite(c.expect?.maxAlt), Number.isFinite(c.expect?.maxToolSteps)]).toEqual([c.id, true, true]);
    }
    // 결재·게시판·양식·학기 흐름이 모두 들어 있다(인계서 8번).
    const ids = cases.map((c) => c.id).join(" ");
    for (const family of ["approval-", "board-", "form-", "season-"]) expect(ids).toContain(family);
  });
  test("일반 사용자는 못 받는다", () => {
    expect(call({ auth: "member" }).code).toBe(403);
    expect(call({ auth: "manager", schools: [{ school: "s1", schoolAuth: "member" }] }).code).toBe(403);
  });
  test("없는 묶음 이름은 404", () => {
    expect(call({ auth: "admin" }, { set: "constructor" }).code).toBe(404);
  });
});
