/** 소유자 「사용량」: 급한 아카데미부터, 재지 않은 것과 상한이 없는 것의 구분, 봇 나누기, 달 고르기 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import i18n from "i18n";
import OwnerUsage from "./Index";
import { TAmount, TUsageAcademy, academyLevel, amountText, byUrgency, levelOf, shortCount } from "./usageModel";

const mockR = jest.fn();
jest.mock("hooks/useDatabase", () => () => ({ R: mockR }));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: { academyId: "root" } }) }));
jest.mock("hooks/useAppPrefix", () => ({ useAppPrefix: () => "" }));
let mockNarrow = false;
jest.mock("hooks/useMediaQuery", () => ({ __esModule: true, default: () => mockNarrow }));

const ko = i18n.getFixedT("ko", "owner");
const GB = 1024 ** 3;
const none: TAmount = { used: 0, limit: null };
const academy = (academyId: string, academyName: string, more: Partial<TUsageAcademy> = {}): TUsageAcademy => ({
  academyId,
  academyName,
  seats: { used: 184, limit: 200 },
  storage: { used: 61 * GB, limit: 150 * GB },
  files: { used: null, limit: null },
  ai: { used: 10_000_000, limit: 100_000_000 },
  mcp: { used: 231_000, limit: null },
  visits: null,
  ...more,
});
const calm = academy("calm", "가온학교");
const near = academy("near", "나래학교", { ai: { used: 85, limit: 100 } });
const over = academy("over", "다솜학교", { storage: { used: 3, limit: 2 } });
const report = (more = {}) => ({ month: "2026-12", firstMonth: "2026-10", academies: [calm, near, over], failed: [], unknownVisits: null, bots: [], ...more });

const show = () => {
  const router = createMemoryRouter([{ path: "*", element: <OwnerUsage /> }], { initialEntries: ["/owner/usage"] });
  render(<RouterProvider router={router} />);
  return router;
};

beforeEach(() => {
  mockNarrow = false;
  mockR.mockReset().mockResolvedValue({ report: report() });
});

describe("상한에 가까운 정도", () => {
  test("80%부터 주의, 상한을 넘으면 넘음. 상한이 없거나 재지 않았으면 평소", () => {
    expect([79, 80, 100, 101].map((used) => levelOf("ai", { used, limit: 100 }))).toEqual(["ok", "near", "near", "over"]);
    expect([none, { used: null, limit: 10 }].map((amount) => levelOf("files", amount))).toEqual(["ok", "ok"]);
  });

  test("사용자는 자리를 넘었을 때만 알린다", () => {
    expect([199, 201].map((used) => levelOf("seats", { used, limit: 200 }))).toEqual(["ok", "over"]);
  });

  test("급한 아카데미부터 놓는다", () => {
    expect(byUrgency([calm, near, over]).map(academyLevel)).toEqual(["over", "near", "ok"]);
  });
});

test("숫자는 짧게, 같은 단위는 한 번만 적는다", () => {
  expect([9999, 10_400, 231_000].map(shortCount)).toEqual(["9,999", "1.04만", "23.1만"]);
  expect(amountText("storage", calm.storage)).toEqual({ used: "61", limit: "150GB" });
  expect(amountText("storage", { used: 610 * 1024 ** 2, limit: 150 * GB })).toEqual({ used: "610MB", limit: "150GB" });
  expect(amountText("ai", calm.ai)).toEqual({ used: "1,000", limit: "1만" });
});

describe("상한 보기", () => {
  test("합계 다음에 급한 순서이고, 재지 않은 것은 그렇게 읽힌다", async () => {
    show();
    const rows = (await screen.findAllByRole("row")).slice(1);
    expect(rows.map((row) => within(row).getByRole("rowheader").textContent)).toEqual([ko("plans.total"), "다솜다솜학교", "나래나래학교", "가온가온학교"]);
    expect(within(rows[0]).getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["552명", "122GB", "-", "2,000 Alt", "69.3만 번"]);
    expect(within(rows[3]).getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["184 / 200명", "61 / 150GB", "-", "1,000 / 1만", "23.1만"]);
    expect(within(rows[3]).getByLabelText(ko("usage.notMeasured"))).toBeTruthy();
  });

  test("걸러 보고, 이름을 누르면 그 아카데미의 플랜이 열린다", async () => {
    const router = show();
    fireEvent.click(await screen.findByRole("button", { name: `${ko("usage.filter.over")} 1` }));
    expect(screen.queryByText("가온학교")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /다솜학교/ }));
    expect(router.state.location).toMatchObject({ pathname: "/owner/academies/over", hash: "#plans" });
  });

  test("휴대폰은 카드로, 다섯 가지를 모두 보인다", async () => {
    mockNarrow = true;
    show();
    const card = within(await screen.findByText("가온학교").then((name) => name.closest("li") as HTMLElement));
    expect(card.getAllByRole("term").map((term) => term.textContent)).toEqual(["사용자", "저장", "파일 전송", "AI", "AI 앱 연결"]);
    expect(screen.queryByRole("table")).toBeNull();
  });
});

describe("접속 보기", () => {
  const openVisits = async () => {
    show();
    await screen.findByText("가온학교");
    fireEvent.click(screen.getByRole("button", { name: ko("usage.view.visits") }));
  };

  test("많이 온 아카데미부터, 주소로 모르는 것은 끝에 두고 합계에 넣는다", async () => {
    const visits = (person: number, ai: number) => ({ person, ai, search: 0, other: 0 });
    mockR.mockResolvedValue({
      report: report({
        academies: [academy("a", "가온학교", { visits: visits(10, 1) }), academy("b", "나래학교", { visits: visits(100, 20) })],
        unknownVisits: visits(1, 5),
        bots: [{ name: "GPTBot", purpose: "training", count: 26 }],
      }),
    });
    await openVisits();
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getByRole("rowheader").textContent)).toEqual([ko("plans.total"), "나래나래학교", "가온가온학교", ko("usage.unknownAddress")]);
    expect(within(rows[0]).getAllByRole("cell").slice(0, 4).map((cell) => cell.textContent)).toEqual(["111", "26", "0", "0"]);
    expect(screen.getByRole("listitem").textContent).toBe(`GPTBot${ko("usage.bots.training")}26`);
  });

  test("기록이 꺼져 있으면 0 대신 그렇게 알린다", async () => {
    await openVisits();
    expect(screen.getByText(ko("usage.visitsOff"))).toBeTruthy();
  });
});

describe("달과 실패", () => {
  test("남아 있는 첫 달보다 앞으로는 못 간다", async () => {
    show();
    const back = await screen.findByRole("button", { name: ko("plans.cost.prev") });
    mockR.mockResolvedValue({ report: report({ month: "2026-11" }) });
    fireEvent.click(back);
    mockR.mockResolvedValue({ report: report({ month: "2026-10" }) });
    fireEvent.click(screen.getByRole("button", { name: ko("plans.cost.prev") }));
    await screen.findByText("가온학교");
    expect(mockR).toHaveBeenLastCalledWith({ location: "platform/usage?month=2026-10" });
    expect((screen.getByRole("button", { name: ko("plans.cost.prev") }) as HTMLButtonElement).disabled).toBe(true);
  });

  test("읽지 못한 아카데미의 이름을 알린다", async () => {
    mockR.mockResolvedValue({ report: report({ failed: ["라온학교"] }) });
    show();
    expect((await screen.findByRole("alert")).textContent).toContain("라온학교");
  });

  test("모두 실패하면 알린다", async () => {
    mockR.mockRejectedValue(new Error("x"));
    show();
    expect((await screen.findByRole("alert")).textContent).toBe(ko("usage.failed"));
  });
});
