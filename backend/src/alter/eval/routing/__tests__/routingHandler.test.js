import { getRoutingRun, startRoutingRun } from "../../../../routes/alterEvalRoutingHandler.js";

const res = () => {
  const out = { code: 0, body: null };
  out.status = (c) => ((out.code = c), out);
  out.send = (b) => ((out.body = b), out);
  return out;
};

describe("라우터 채점 경로(#872)", () => {
  test("학원 관리자가 아니면 보지도 시작하지도 못한다", async () => {
    for (const auth of ["manager", "member", "owner"]) {
      const seen = res();
      getRoutingRun({ user: { auth, academyId: "a1" } }, seen);
      expect(seen.code).toBe(403);
      const started = res();
      await startRoutingRun({ user: { auth, academyId: "a1" }, body: { split: "dev" } }, started);
      expect(started.code).toBe(403);
    }
  });

  test("관리자는 아직 돌린 적 없는 상태를 본다", () => {
    const seen = res();
    getRoutingRun({ user: { auth: "admin", academyId: "never-run" } }, seen);
    expect(seen.code).toBe(200);
    expect(seen.body).toEqual({ run: { state: "idle" } });
  });

  test("분할이 틀리면 키를 읽기 전에 거절한다", async () => {
    const started = res();
    await startRoutingRun({ user: { auth: "admin", academyId: "a1" }, body: { split: "all" } }, started);
    expect(started.code).toBe(400);
    expect(started.body.message).toBe("INVALID_SPLIT");
  });
});
