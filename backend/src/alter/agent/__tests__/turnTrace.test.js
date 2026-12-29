import { createTurnTracer, turnOutcomeCode } from "../turnTrace.js";
import { runAlterAgent } from "../runAlterAgent.js";
import { registerAuditPort, resetAuditPort } from "../../skills/auditPort.js";

const ctx = { academyId: "acad", conversationId: "conv-1", academy: {}, school: { schoolName: "햇살중학교" }, user: { _id: "u1" } };

describe("턴 기록(#875)", () => {
  test("끝난 턴은 단계·노트 id·토큰을 한 줄로 남기고, 다시 불러도 한 번만 쓴다", async () => {
    const rows = [];
    let calls = 0;
    const tracer = createTurnTracer({ ctx, skillGate: { actor: { role: "teacher" } }, mode: "chat", modelCalls: () => calls, record: (row) => rows.push(row) });
    await tracer.stages.run("preload", () => null);
    await tracer.stages.run("loop", () => { calls += 2; }, { needsModel: true });
    tracer.stages.skip("review-draft", { needsModel: true });
    tracer.notes([{ id: "language", when: "영어로 물을 때" }, { id: "past-season" }]);
    tracer.record({ tokens: { totalTokens: 120 } });
    tracer.record({ tokens: { totalTokens: 999 } });
    expect(rows).toHaveLength(1);
    const [row] = rows;
    expect(row).toMatchObject({
      academyId: "acad",
      userId: "u1",
      role: "teacher",
      skillId: "agent",
      kind: "chat",
      decision: "trace",
      reasonCode: "TURN_OK",
      conversationId: "conv-1",
      costEstimate: 120,
      noteIds: ["language", "past-season"],
    });
    expect(row.stages.map((stage) => [stage.name, stage.modelCalls, Boolean(stage.skipped)])).toEqual([
      ["preload", 0, false],
      ["loop", 2, false],
      ["review-draft", 0, true],
    ]);
  });

  test("단계가 실패하면 그 단계까지의 기록을 바로 남기고 오류 코드를 붙인다", async () => {
    const rows = [];
    const tracer = createTurnTracer({ ctx, mode: "schedule", modelCalls: () => 0, record: (row) => rows.push(row) });
    await tracer.stages.run("preload", () => null);
    const boom = Object.assign(new Error("x"), { code: "PROVIDER_TIMEOUT" });
    await expect(tracer.stages.run("loop", () => { throw boom; })).rejects.toBe(boom);
    tracer.record({});
    expect(rows).toHaveLength(1);
    expect(rows[0].reasonCode).toBe("STAGE_FAILED");
    expect(rows[0].kind).toBe("schedule");
    expect(rows[0].stages.at(-1)).toMatchObject({ name: "loop", error: "PROVIDER_TIMEOUT" });
  });

  test("고리 멈춤 규칙은 끝난 까닭으로 남는다", () => {
    expect(turnOutcomeCode({ stop: { rule: "same_call" } })).toBe("STOP_SAME_CALL");
    expect(turnOutcomeCode({ failed: "loop", stop: { rule: "step_limit" } })).toBe("STAGE_FAILED");
    expect(turnOutcomeCode({})).toBe("TURN_OK");
  });

  test("runAlterAgent가 모델을 부른 단계를 세어 감사 포트에 남긴다", async () => {
    const recorded = [];
    registerAuditPort((entry) => recorded.push(entry));
    try {
      await runAlterAgent({
        ctx,
        input: { message: "내일 일정 알려 줘", now: new Date("2026-12-13T10:14:00Z") },
        mode: "chat",
        tools: [],
        provider: { async generate() { return { text: "내일은 일정이 없습니다.", toolCalls: [], usage: { totalTokens: 7 } }; } },
      });
    } finally {
      resetAuditPort();
    }
    const traces = recorded.filter((entry) => entry.decision === "trace");
    expect(traces).toHaveLength(1);
    const loop = traces[0].stages.find((stage) => stage.name === "loop");
    expect(loop.modelCalls).toBe(1);
    expect(traces[0].costEstimate).toBe(7);
    expect(Array.isArray(traces[0].noteIds)).toBe(true);
    expect(JSON.stringify(traces[0])).not.toContain("내일 일정");
  });
});
