import { describeRun } from "./RoutingEval";

describe("라우터 채점 결과 글(#872)", () => {
  test("돌린 적 없음·채점 중·실패를 한 줄로 보인다", () => {
    expect(describeRun({ state: "idle" })).toEqual(["아직 돌린 적이 없습니다."]);
    const base = { split: "heldout", provider: "gemini", model: "m" };
    expect(describeRun({ state: "running", ...base, done: 3, total: 10 })[0]).toContain("채점 중 3/10");
    expect(describeRun({ state: "failed", ...base, error: "RUN_FAILED" })[0]).toContain("실패(RUN_FAILED)");
  });

  test("끝나면 두 라우터 숫자와 완료 조건, 키 확인 안내를 보인다", () => {
    const score = { total: 4, wrongWriteRate: 0, wrongWrite: 0, skillAccuracy: 1, familyMissRate: 0, clarifyRecall: 0, deferred: 1 };
    const lines = describeRun({
      state: "done",
      split: "dev",
      provider: "gemini",
      model: "m",
      rules: score,
      modelRouter: score,
      comparison: { pass: true, injectionWidened: 0, fallbacks: 4, p50Ms: 10, p95Ms: 20 },
      fallbackReasons: { CALL_FAILED: 4 },
      allFallback: true,
      tokens: 25000,
    });
    expect(lines[0]).toContain("4건 · 2.5 Alt");
    expect(lines.join("\n")).toContain("완료 조건 충족");
    expect(lines.join("\n")).toContain("CALL_FAILED 4");
    expect(lines[lines.length - 1]).toContain("키와 모델을 확인");
  });
});
