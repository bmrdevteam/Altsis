/** 모델별 사용량: 토큰 × 배수(그림·검색은 횟수 × 한 번 값) = Alt 풀이, 자체 키 안내, 기록 없음. */
import { render, screen } from "@testing-library/react";
import i18n from "i18n";
import AiModelUsage from "./AiModelUsage";

const mockR = jest.fn();
jest.mock("hooks/useDatabase", () => () => ({ R: mockR }));

const ko = i18n.getFixedT("ko");
const row = (rest: object) => ({ kind: "model", provider: "anthropic", model: "m", name: "이름", beforeRate: false, rate: 1, calls: 1, tokens: 10000, alts: 1, ...rest });

beforeEach(() => mockR.mockReset());

test("줄마다 Alt가 된 계산과 비율을 적고 합계를 낸다", async () => {
  mockR.mockResolvedValue({
    report: {
      month: "2026-12",
      ownKey: true,
      models: [
        row({ model: "s", name: "상위", rate: 40, calls: 2, tokens: 30000, alts: 120 }),
        row({ kind: "image", provider: "gemini", model: "g", name: "그림 모델", rate: undefined, each: 50, calls: 2, tokens: 0, alts: 100 }),
        row({ model: "h", name: "바탕", calls: 98, tokens: 800000, alts: 80 }),
        row({ kind: "search", model: "h", name: "바탕", rate: undefined, each: 15, calls: 4, tokens: 0, alts: 60 }),
        row({ model: "s", name: "상위", beforeRate: true, alts: 0 }),
      ],
    },
  });
  render(<AiModelUsage academyId="a1" />);
  const items = (await screen.findAllByRole("listitem")).map((item) => item.textContent);
  expect(items[0]).toBe("상위120 Alt 33%요청 2번 · 30,000 토큰 ÷ 10,000 × 40배");
  expect(items[1]).toBe("그림 모델100 Alt 28%그림 2장 × 50 Alt");
  expect(items[3]).toBe("웹 검색 · 바탕60 Alt 17%검색 4번 × 15 Alt");
  expect(items[2]).toBe("바탕80 Alt 22%요청 98번 · 800,000 토큰 ÷ 10,000 × 1배");
  expect(items[4]).toContain(ko("owner:plans.models.beforeRate"));
  expect(screen.getByText("360 Alt")).toBeTruthy();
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
