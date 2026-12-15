import { TAlterAuditRecord } from "types/alterAudits";
import {
  formatMs,
  outcomeLabel,
  stageLine,
  summarizeNotes,
  summarizeOutcomes,
  summarizeStages,
} from "./turnTraceModel";

const turn = (over: Partial<TAlterAuditRecord> = {}): TAlterAuditRecord => ({
  createdAt: "2026-12-15T12:00:00.000Z",
  decision: "trace",
  reasonCode: "TURN_OK",
  ...over,
});

describe("turnTraceModel (#875)", () => {
  it("단계를 흐름 순서로 모으고 평균·최대·모델 호출·실패·건너뜀을 센다", () => {
    const rows = [
      turn({
        stages: [
          { name: "loop", at: 20, ms: 800, modelCalls: 1 },
          { name: "preload", at: 0, ms: 20, modelCalls: 0 },
          { name: "review", at: 900, ms: 0, modelCalls: 0, skipped: true },
        ],
      }),
      turn({
        reasonCode: "STAGE_FAILED",
        stages: [
          { name: "preload", at: 0, ms: 40, modelCalls: 0 },
          { name: "loop", at: 40, ms: 1200, modelCalls: 2, error: "TIMEOUT" },
        ],
      }),
    ];
    const stages = summarizeStages(rows);
    expect(stages.map((s) => s.name)).toEqual(["preload", "loop", "review"]);
    expect(stages[0]).toMatchObject({ turns: 2, avgMs: 30, maxMs: 40, modelCalls: 0, errors: 0 });
    expect(stages[1]).toMatchObject({ turns: 2, avgMs: 1000, maxMs: 1200, modelCalls: 3, errors: 1 });
    expect(stages[2]).toMatchObject({ turns: 0, skipped: 1, avgMs: 0 });
  });

  it("노트는 턴마다 한 번만 세고 조건 글을 붙여 많이 붙은 순으로 준다", () => {
    const notes = summarizeNotes(
      [turn({ noteIds: ["b", "a", "a"] }), turn({ noteIds: ["a"] }), turn({})],
      { a: "보드 화면일 때" },
    );
    expect(notes).toEqual([
      { id: "a", turns: 2, when: "보드 화면일 때" },
      { id: "b", turns: 1, when: "" },
    ]);
  });

  it("턴 결과를 세고 모르는 코드는 그대로 보인다", () => {
    const outcomes = summarizeOutcomes([turn({}), turn({}), turn({ reasonCode: "STOP_NEW" })]);
    expect(outcomes).toEqual([
      { code: "TURN_OK", label: "끝까지 마침", turns: 2 },
      { code: "STOP_NEW", label: "STOP_NEW", turns: 1 },
    ]);
    expect(outcomeLabel("STOP_SAME_CALL")).toBe("같은 호출 반복으로 멈춤");
  });

  it("한 턴의 흐름을 한 줄로 쓰고 시간을 읽기 쉽게 쓴다", () => {
    expect(
      stageLine([
        { name: "preload", at: 0, ms: 12, modelCalls: 0 },
        { name: "review", at: 10, ms: 0, modelCalls: 0, skipped: true },
        { name: "loop", at: 12, ms: 840, modelCalls: 1 },
        { name: "final-text", at: 900, ms: 3, modelCalls: 0, error: "TypeError" },
      ]),
    ).toBe("preload 12ms · loop 840ms(모델 1) · final-text 실패(TypeError)");
    expect(formatMs(950)).toBe("950ms");
    expect(formatMs(1830)).toBe("1.8초");
  });
});
