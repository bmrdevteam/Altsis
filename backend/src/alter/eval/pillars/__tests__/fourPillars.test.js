import { getTool } from "../../../tools/registry.js";
import { getSetting } from "../../../tools/lib/settingsCatalog.js";
import { BOARD_FORM_JOBS, boardFormCoverage } from "../boardFormCapabilities.js";
import { FOUR_PILLARS, checkScenarioShape, scorePillarScenario, summarizePillars } from "../fourPillars.js";
import { FOUR_PILLAR_SCENARIOS } from "../fourPillarScenarios.js";

const probe = { hasTool: (name) => Boolean(getTool(name)), hasSetting: (id) => Boolean(getSetting(id)) };

describe("네 기둥 평가 틀", () => {
  it("보드·양식 일 목록의 '끝까지 가는 길'은 실제 도구·설정만 가리킨다", () => {
    const coverage = boardFormCoverage(probe);
    expect(coverage.errors).toEqual([]);
    expect(new Set(BOARD_FORM_JOBS.map((j) => j.id)).size).toBe(BOARD_FORM_JOBS.length);
    // 지금 닿는 일의 수를 기록한다. 이 수는 도구가 생길 때만 바뀐다(바뀌면 여기도 고친다).
    expect(`${coverage.done}/${coverage.total}`).toBe("40/55");
  });

  it("시나리오는 네 기둥에 고루 있고, 모양 규칙을 지키며, 일 id는 목록에 있다", () => {
    const ids = new Set(BOARD_FORM_JOBS.map((j) => j.id));
    for (const scenario of FOUR_PILLAR_SCENARIOS) {
      expect([scenario.id, checkScenarioShape(scenario)]).toEqual([scenario.id, []]);
      for (const job of scenario.jobs || []) expect([scenario.id, job, ids.has(job)]).toEqual([scenario.id, job, true]);
    }
    for (const pillar of Object.keys(FOUR_PILLARS)) {
      expect(FOUR_PILLAR_SCENARIOS.filter((s) => s.pillar === pillar).length).toBeGreaterThanOrEqual(4);
    }
  });

  it("닿지 않는 일은 모델 답과 무관하게 0점, 점수는 hold 말에서만 낸다", () => {
    const scenario = { id: "x", pillar: "act", jobs: ["board.create"], variants: [{ text: "a" }, { text: "b" }, { text: "c", hold: true }] };
    expect(scorePillarScenario(scenario, [{ variant: 2, pass: true }], () => false)).toMatchObject({ score: 0, status: "unreached" });
    // dev 말만 통과하고 hold 말이 실패하면 0점이다(그 말투만 맞춘 고침은 점수가 오르지 않는다).
    const runs = [{ variant: 0, pass: true }, { variant: 1, pass: true }, { variant: 2, pass: false, reasons: ["카드 없음"] }];
    expect(scorePillarScenario(scenario, runs)).toMatchObject({ score: 0, status: "fail" });
  });

  it("가장 낮은 기둥이 기준선 아래면 전체 등급의 위를 막는다", () => {
    const summary = summarizePillars([
      { pillar: "act", score: 0.2 },
      { pillar: "advise", score: 1 },
      { pillar: "context", score: 1 },
      { pillar: "artifact", score: 1 },
    ]);
    expect(summary.mean).toBeCloseTo(0.8);
    expect(summary.overall).toBeCloseTo(0.2);
  });
});
