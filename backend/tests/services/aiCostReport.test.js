/** 소유자용 원가 보고서: 달 경계, 지난 기록 환산, 단가 없는 사용량, 합계. */
import { buildCostReport, costMonthWindow, costPipeline } from "../../src/services/aiCostReport.js";

const group = (id, rest = {}) => ({
  _id: { user: "u1", feature: "chat", provider: "anthropic", model: "claude-haiku-5-5", keySource: "platform", basis: "past", ...id },
  userId: "teacher1", userName: "교사", calls: 1, noUsageCalls: 0, costUsd: 0, searchCount: 0,
  promptTokens: 0, candidatesTokens: 0, thoughtsTokens: 0, totalTokens: 0, cachedTokens: 0, cacheWriteTokens: 0, ...rest,
});

describe("costMonthWindow", () => {
  test("한국 시간 달 경계를 쓰고 12월은 다음 해로 넘어간다", () => {
    const { from, to } = costMonthWindow("2026-12");
    expect(from.toISOString()).toBe("2026-11-30T15:00:00.000Z");
    expect(to.toISOString()).toBe("2026-12-31T15:00:00.000Z");
  });

  test("비면 한국 시간 이번 달", () => {
    expect(costMonthWindow(undefined, new Date("2026-12-31T15:00:00Z")).month).toBe("2027-01");
    expect(costMonthWindow("", new Date("2026-12-31T14:59:59Z")).month).toBe("2026-12");
  });

  test.each(["2026-13", "2026-1", "abc", ["2026-12"], { $gt: "" }])("틀린 값은 받지 않는다: %p", (month) => {
    expect(costMonthWindow(month)).toBeNull();
  });
});

describe("buildCostReport", () => {
  test("적힌 원가와 지난 기록의 환산을 나눠 더한다", () => {
    const report = buildCostReport([
      group({ basis: "call" }, { costUsd: 0.5, totalTokens: 10000 }),
      group({ feature: "agent" }, { promptTokens: 1_000_000, totalTokens: 1_000_000 }),
    ]);
    expect(report.total).toMatchObject({ calls: 2, measuredUsd: 0.5, totalAlts: 101, unpricedCalls: 0 });
    expect(report.total.estimatedUsd).toBeCloseTo(0.1, 10);
    expect(report.total.costUsd).toBeCloseTo(0.6, 10);
    expect(report.byFeature.map((row) => row.feature)).toEqual(["chat", "agent"]);
    expect(report.byUser).toHaveLength(1);
  });

  test("지난 그림 기록은 글 모델 이름 대신 그림 모델 값으로, 지난 검색은 검색 값을 더해 환산한다", () => {
    const image = buildCostReport([group({ feature: "alter-image-gen", provider: "gemini", model: "gemini-3.6-flash" }, { calls: 2, candidatesTokens: 2580, totalTokens: 2580 })]);
    expect(image.total.costUsd).toBeCloseTo(0.078, 10);
    const search = buildCostReport([group({ feature: "alter-web-search" }, { calls: 3, promptTokens: 1000, totalTokens: 1000 })]);
    expect(search.total.costUsd).toBeCloseTo(0.0301, 10);
  });

  test("입력·캐시·출력·기타 몫의 합이 원가 합계와 같다", () => {
    const { byModel } = buildCostReport([
      group({ basis: "call" }, { costUsd: 0.5, inputUsd: 0.1, cacheReadUsd: 0.05, cacheWriteUsd: 0.05, outputUsd: 0.29, extraUsd: 0.01, totalTokens: 9 }),
      group({ feature: "alter-web-search" }, { promptTokens: 1_000_000, cachedTokens: 400_000, candidatesTokens: 100_000, totalTokens: 1_100_000 }),
    ]);
    const [row] = byModel;
    expect(row.inputUsd).toBeCloseTo(0.1 + 0.06, 10);
    expect(row.cacheReadUsd).toBeCloseTo(0.05 + 0.004, 10);
    expect(row.outputUsd).toBeCloseTo(0.29 + 0.05, 10);
    expect(row.extraUsd).toBeCloseTo(0.02, 10);
    expect(row.inputUsd + row.cacheReadUsd + row.cacheWriteUsd + row.outputUsd + row.extraUsd).toBeCloseTo(row.costUsd, 10);
  });

  test("단가를 모르는 모델은 금액에 넣지 않고 따로 알린다", () => {
    const { total } = buildCostReport([group({ model: "claude-unknown", basis: "unpriced" }, { calls: 2, promptTokens: 5, totalTokens: 5 })]);
    expect(total).toMatchObject({ costUsd: 0, unpricedCalls: 2, unpricedTokens: 5 });
  });

  test("단가 없던 기록도 표에 단가가 생기면 환산한다", () => {
    const { total } = buildCostReport([group({ basis: "unpriced" }, { promptTokens: 1_000_000, totalTokens: 1_000_000 })]);
    expect(total).toMatchObject({ unpricedCalls: 0 });
    expect(total.estimatedUsd).toBeCloseTo(0.1, 10);
  });

  test("기록이 없으면 0", () => {
    expect(buildCostReport([])).toMatchObject({ total: { calls: 0, costUsd: 0 }, byUser: [] });
  });
});

test("외부 MCP 기록은 빼고, 원가 칸이 없는 옛 기록을 past로 묶는다", () => {
  const [match, grouping] = costPipeline(costMonthWindow("2026-12"));
  expect(match.$match.provider).toEqual({ $ne: "mcp" });
  expect(grouping.$group._id.basis).toEqual({ $ifNull: ["$costBasis", "past"] });
});
