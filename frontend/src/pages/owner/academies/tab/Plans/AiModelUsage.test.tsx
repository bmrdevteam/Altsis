/** 모델별 사용량: 토큰 × 배수 = Alt 풀이, 기본·고급 몫, 자체 키 안내, 기록 없음. */
import { render, screen } from "@testing-library/react";
import i18n from "i18n";
import AiModelUsage from "./AiModelUsage";

const mockR = jest.fn();
jest.mock("hooks/useDatabase", () => () => ({ R: mockR }));

const ko = i18n.getFixedT("ko");
const row = (rest: object) => ({ provider: "anthropic", model: "m", name: "이름", upper: false, beforeRate: false, rate: 1, calls: 1, tokens: 10000, alts: 1, ...rest });

beforeEach(() => mockR.mockReset());

test("모델마다 요청·토큰·배수와 Alt, 비율을 적고 합계를 낸다", async () => {
  mockR.mockResolvedValue({
    report: {
      month: "2026-12",
      ownKey: true,
      models: [
        row({ model: "s", name: "상위", upper: true, rate: 40, calls: 2, tokens: 30000, alts: 120 }),
        row({ model: "h", name: "바탕", calls: 98, tokens: 800000, alts: 80 }),
        row({ model: "s", name: "상위", upper: true, beforeRate: true, alts: 0 }),
      ],
    },
  });
  render(<AiModelUsage academyId="a1" />);
  const items = (await screen.findAllByRole("listitem")).map((item) => item.textContent);
  expect(items[0]).toBe("상위고급120 Alt 60%요청 2번 · 30,000 토큰 ÷ 10,000 × 40배");
  expect(items[1]).toBe("바탕기본80 Alt 40%요청 98번 · 800,000 토큰 ÷ 10,000 × 1배");
  expect(items[2]).toContain(ko("owner:plans.models.beforeRate"));
  expect(screen.getByText("200 Alt")).toBeTruthy();
  expect(screen.getByLabelText("Alt: 기본 모델 40%, 고급 모델 60%")).toBeTruthy();
  expect(screen.getByText(ko("owner:plans.models.ownKey"))).toBeTruthy();
  expect(mockR).toHaveBeenCalledWith({ location: "academies/a1/ai/model-usage" });
});

test("기록이 없는 달은 없다고 적고, 읽지 못하면 알린다", async () => {
  mockR.mockResolvedValueOnce({ report: { month: "2026-12", ownKey: false, models: [] } });
  render(<AiModelUsage academyId="a1" />);
  expect(await screen.findByText(ko("owner:plans.models.empty"))).toBeTruthy();
  mockR.mockRejectedValueOnce(new Error("x"));
  render(<AiModelUsage academyId="a2" />);
  expect((await screen.findByRole("alert")).textContent).toBe(ko("owner:plans.models.failed"));
});
