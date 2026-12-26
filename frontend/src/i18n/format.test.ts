import i18n from "./index";
import { formatDate, formatDateTime, formatDateTimeWithWeekday, formatShortDate, formatShortDateTime, intlLocale } from "./format";
import { setSchoolTimeSetting } from "./schoolTime";

const at = "2026-12-08T01:30:00.000Z";

afterEach(async () => {
  setSchoolTimeSetting(null);
  await i18n.changeLanguage("ko");
});

describe("날짜 적기", () => {
  test("한국어 화면은 전과 같은 글자다(ko-KR)", () => {
    expect(intlLocale()).toBe("ko-KR");
    expect(formatDateTime(at)).toBe(
      new Date(at).toLocaleString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    );
    expect(formatDate(at)).toBe(
      new Date(at).toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" })
    );
    expect(formatShortDate(at)).toBe(
      new Date(at).toLocaleDateString("ko-KR", { month: "2-digit", day: "2-digit" })
    );
  });

  test("영어 화면은 en-US로 적는다", async () => {
    await i18n.changeLanguage("en");
    expect(intlLocale()).toBe("en-US");
    expect(formatDate(at)).toBe(
      new Date(at).toLocaleDateString("en-US", { year: "numeric", month: "2-digit", day: "2-digit" })
    );
  });
});

describe("한 번 만든 포매터를 다시 쓴다", () => {
  const clock = { hour: "2-digit", minute: "2-digit" } as const;
  const day = { year: "numeric", month: "2-digit", day: "2-digit" } as const;

  test("글자는 toLocaleString과 같다", () => {
    expect(formatDateTimeWithWeekday(at)).toBe(new Date(at).toLocaleString("ko-KR", { ...day, weekday: "short", ...clock }));
    expect(formatShortDateTime(at)).toBe(
      new Date(at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })
    );
  });

  test("학교 시간대나 언어가 바뀌면 바뀐 대로 적는다", async () => {
    setSchoolTimeSetting({ timezone: "Asia/Seoul" });
    const seoul = formatDateTime(at);
    setSchoolTimeSetting({ timezone: "America/New_York" });
    expect(formatDateTime(at)).toBe(new Date(at).toLocaleString("ko-KR", { ...day, ...clock, timeZone: "America/New_York" }));
    expect(formatDateTime(at)).not.toBe(seoul);
    await i18n.changeLanguage("en");
    expect(formatDateTime(at)).toBe(new Date(at).toLocaleString("en-US", { ...day, ...clock, timeZone: "America/New_York" }));
  });

  test("날짜가 아닌 값은 전처럼 Invalid Date로 적는다", () => {
    expect(formatDateTime("없음")).toBe(new Date("없음").toLocaleString("ko-KR"));
  });

  test("수천 줄을 적어도 포매터는 한 번만 만든다", () => {
    setSchoolTimeSetting({ timezone: "Asia/Tokyo" });
    const made = jest.spyOn(Intl, "DateTimeFormat");
    for (let i = 0; i < 1000; i++) formatDate(at);
    expect(made).toHaveBeenCalledTimes(1);
    made.mockRestore();
  });
});
