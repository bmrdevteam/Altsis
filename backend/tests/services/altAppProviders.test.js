import { buildProviderRequest, listProviders } from "../../src/services/altAppProviders.js";

describe("alt app providers", () => {
  const previous = process.env.ALT_APP_EXTRA_PROVIDERS;

  afterEach(() => {
    if (previous == null) delete process.env.ALT_APP_EXTRA_PROVIDERS;
    else process.env.ALT_APP_EXTRA_PROVIDERS = previous;
  });

  test("기본 자료는 날씨, 대기질, 공휴일이다", () => {
    expect(listProviders().map((item) => item.id)).toEqual(["weather", "air", "holidays"]);
  });

  test("외부 요청 주소에 사용자 정보를 넣지 않는다", () => {
    const built = buildProviderRequest("weather", {
      latitude: 37.5,
      longitude: 127,
      userId: "teacher",
      email: "teacher@school.test",
    });
    expect(built.url).toContain("latitude=37.5");
    expect(built.url).not.toContain("teacher");
    expect(built.url.startsWith("https://api.open-meteo.com/")).toBe(true);
  });

  test("목록에 없는 자료는 거절한다", () => {
    expect(() => buildProviderRequest("secret-api", {})).toThrow(/허용되지 않은 자료/);
  });

  test("관리자가 추가한 https 자료만 붙인다", () => {
    process.env.ALT_APP_EXTRA_PROVIDERS = JSON.stringify([
      { id: "sample", label: "예시", url: "https://example.com/public?year={year}" },
      { id: "bad", url: "http://example.com/insecure" },
    ]);
    const built = buildProviderRequest("sample", { year: 2026, userId: "student" });
    expect(built.url).toBe("https://example.com/public?year=2026");
    expect(listProviders().some((item) => item.id === "bad")).toBe(false);
  });
});
