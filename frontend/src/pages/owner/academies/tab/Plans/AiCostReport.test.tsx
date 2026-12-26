/** 소유자용 AI 원가 보고서: 금액·추정·단가 없음 표시, 달 옮기기, 실패. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import i18n from "i18n";
import AiCostReport from "./AiCostReport";
import { formatUsd, shiftMonth } from "./aiCostModel";

const mockR = jest.fn();
jest.mock("hooks/useDatabase", () => () => ({ R: mockR }));
jest.mock("./Index", () => ({ PlanHint: () => null }));

const ko = i18n.getFixedT("ko");

const amounts = (rest = {}) => ({
  calls: 1, totalTokens: 10000, totalAlts: 1, noUsageCalls: 0, measuredUsd: 0, estimatedUsd: 0, costUsd: 0,
  unpricedCalls: 0, unpricedTokens: 0, inputUsd: 0, cacheReadUsd: 0, cacheWriteUsd: 0, outputUsd: 0, extraUsd: 0, ...rest,
});

const report = {
  month: "2026-12",
  priceVersion: "2026-12-26",
  total: amounts({ calls: 3, totalTokens: 50000, totalAlts: 5, costUsd: 1.5, estimatedUsd: 0.25, unpricedCalls: 1, unpricedTokens: 20000 }),
  byKeySource: [{ ...amounts({ costUsd: 1.5 }), keySource: "platform" }],
  byFeature: [{ ...amounts({ costUsd: 1.5 }), feature: "agent", label: "Alter 에이전트" }],
  byUser: [{ ...amounts({ costUsd: 1.5 }), user: "u1", userId: "teacher1", userName: "교사" }],
  byModel: [
    { ...amounts({ costUsd: 1.5, inputUsd: 0.5, cacheReadUsd: 0.1, cacheWriteUsd: 0.2, outputUsd: 0.7 }), provider: "anthropic", model: "claude-haiku-5-5" },
    { ...amounts({ unpricedCalls: 1 }), provider: "gemini", model: "gemini-x" },
  ],
};

beforeEach(() => mockR.mockReset());

test("합계와 추정 몫, 단가를 모르는 모델을 나눠 보인다", async () => {
  mockR.mockResolvedValue({ report });
  render(<AiCostReport academyId="a1" />);
  expect(await screen.findByText(ko("owner:plans.cost.estimated", { amount: "US$0.25" }))).toBeTruthy();
  expect(screen.getByText(ko("owner:plans.cost.unpriced", { alts: "2", models: "gemini-x" }))).toBeTruthy();
  expect(screen.getByText("교사 (teacher1)")).toBeTruthy();
  // 단가를 모르는 줄에는 0달러를 적지 않는다.
  expect(screen.getByText("gemini-x").closest("tr")?.textContent).not.toContain("US$");
  expect(mockR).toHaveBeenCalledWith({ location: "academies/a1/ai/cost" });
});

test("모델별 표는 원가를 입력·캐시(읽기+쓰기)·출력·기타로 나눈다", async () => {
  mockR.mockResolvedValue({ report });
  render(<AiCostReport academyId="a1" />);
  const row = (await screen.findByText("claude-haiku-5-5")).closest("tr") as HTMLTableRowElement;
  expect(Array.from(row.cells).map((cell) => cell.textContent)).toEqual([
    "claude-haiku-5-5", "1", "1", "US$1.50", "US$0.50", "US$0.30", "US$0.70", "–",
  ]);
});

test("지난달을 부르고, 이번 달보다 뒤로는 가지 못한다", async () => {
  mockR.mockResolvedValue({ report });
  render(<AiCostReport academyId="a1" />);
  const next = (await screen.findByLabelText(ko("owner:plans.cost.next"))) as HTMLButtonElement;
  expect(next.disabled).toBe(true);
  fireEvent.click(screen.getByLabelText(ko("owner:plans.cost.prev")));
  await waitFor(() => expect(mockR).toHaveBeenLastCalledWith({ location: "academies/a1/ai/cost?month=2026-11" }));
  expect(next.disabled).toBe(false);
  await screen.findByText("교사 (teacher1)");
});

test("읽지 못하면 까닭을 보인다", async () => {
  mockR.mockRejectedValue(new Error("x"));
  render(<AiCostReport academyId="a1" />);
  expect((await screen.findByRole("alert")).textContent).toBe(ko("owner:plans.cost.failed"));
});

test("작은 금액과 해를 넘는 달", () => {
  expect(formatUsd(0.0045)).toBe("US$0.0045");
  expect(formatUsd(12.345)).toBe("US$12.35");
  expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  expect(shiftMonth("2026-01", -1)).toBe("2025-12");
});
