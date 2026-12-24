/**
 * 목록 줄의 시각은 흐른 시간이 아니라 달력 날로 가른다(#2687).
 * 채팅방 목록(common:msgr.*)과 Alter 대화 목록(alter:history.*)이 같은 셈을 쓴다.
 * Intl이 적는 글(시각·날짜)은 실행 환경마다 달라 얼리지 않고 같은 옵션으로 그 자리에서 적어 견준다.
 */
import i18n from "i18n";
import { formatAlterListTime } from "layout/navbar/alterUi/conversationLabels";
import { formatDateWith, formatTimeWith } from "./format";
import { formatListTime, screenDaysApart } from "./listTime";
import { setSchoolTimeSetting } from "./schoolTime";
import { BROWSER_ZONES, useBrowserZone } from "./testing/fixtures/browserZone";

const SEOUL = "Asia/Seoul";
const NY = "America/New_York";
const HM = { hour: "2-digit", minute: "2-digit" } as const;
const MD = { month: "short", day: "numeric" } as const;
const OFFSET_HOURS: Record<string, number> = { UTC: 0, [SEOUL]: 9, [NY]: -5 };

/** 그 시간대(12월: 서머타임 없음)의 벽시계 「YYYY-MM-DD HH:mm」을 순간으로 */
const at = (zone: string, wall: string) =>
  new Date(Date.parse(`${wall.replace(" ", "T")}:00.000Z`) - OFFSET_HOURS[zone] * 3600000).toISOString();

const chatWords = {
  yesterday: () => i18n.t("common:msgr.yesterday"),
  daysAgo: (n: number) => i18n.t("common:msgr.daysAgo", { n }),
};
const clock = (iso: string) => formatTimeWith(iso, HM);
const shortDate = (iso: string) => formatDateWith(iso, MD);

beforeAll(() => {
  jest.useFakeTimers();
});
afterAll(async () => {
  jest.useRealTimers();
  await i18n.changeLanguage("ko");
});
afterEach(() => setSchoolTimeSetting(null));

/** 화면의 날이 zone인 자리에서 두 목록이 같은 날 기준으로 적는지 */
const dayCases = (zone: string) => {
  const now = (wall: string) => jest.setSystemTime(new Date(at(zone, wall)));

  describe.each(["ko", "en"] as const)("%s 화면", (language) => {
    beforeAll(async () => {
      await i18n.changeLanguage(language);
    });
    const yesterday = () => (language === "ko" ? "어제" : "Yesterday");

    test("어제 저녁 8시 글은 오늘 오후 3시(19시간 뒤)에 「어제」다", () => {
      now("2026-12-22 15:00");
      const sent = at(zone, "2026-12-21 20:00");
      expect(formatListTime(sent, chatWords)).toBe(yesterday());
      expect(formatAlterListTime(sent)).toBe(yesterday());
    });

    test("그저께 밤 글은 25시간 뒤 새벽에 「어제」가 아니라 이틀 전이다", () => {
      now("2026-12-23 00:30");
      const sent = at(zone, "2026-12-21 23:30");
      expect(formatListTime(sent, chatWords)).toBe(language === "ko" ? "2일 전" : "2d ago");
      expect(formatAlterListTime(sent)).toBe(language === "ko" ? "2일 전" : "2 days ago");
    });

    test("23:59 글은 자정 전에는 시각, 00:01에는 「어제」다", () => {
      const sent = at(zone, "2026-12-21 23:59");
      now("2026-12-21 23:59");
      expect(formatListTime(sent, chatWords)).toBe(clock(sent));
      now("2026-12-22 00:01");
      expect(formatListTime(sent, chatWords)).toBe(yesterday());
      expect(formatAlterListTime(sent)).toBe(yesterday());
    });

    test("오늘 0시 1분 글은 23시간 뒤에도 시각이다", () => {
      now("2026-12-22 23:30");
      const sent = at(zone, "2026-12-22 00:01");
      expect(formatListTime(sent, chatWords)).toBe(clock(sent));
      expect(formatAlterListTime(sent)).toBe(clock(sent));
    });

    test("엿새 앞까지는 「N일 전」, 이레 앞부터는 날짜다(달과 해를 넘어도)", () => {
      now("2027-01-02 09:00");
      const six = at(zone, "2026-12-27 23:00");
      const seven = at(zone, "2026-12-26 23:00");
      expect(formatListTime(six, chatWords)).toBe(language === "ko" ? "6일 전" : "6d ago");
      expect(formatListTime(seven, chatWords)).toBe(shortDate(seven));
      expect(formatAlterListTime(seven)).toBe(shortDate(seven));
    });

    test("시계가 어긋나 앞날로 찍힌 글은 시각, 빈 값은 빈 글이다", () => {
      now("2026-12-22 23:59");
      const ahead = at(zone, "2026-12-23 00:02");
      expect(formatListTime(ahead, chatWords)).toBe(clock(ahead));
      expect(formatListTime(undefined, chatWords)).toBe("");
      expect(formatAlterListTime("")).toBe("");
    });
  });
};

describe.each(BROWSER_ZONES)("시간대를 저장하지 않은 학원 — 브라우저 %s의 날로 가른다", (browser) => {
  useBrowserZone(browser);
  dayCases(browser);
});

describe.each(BROWSER_ZONES)("시간대를 저장한 학원 — 브라우저 %s", (browser) => {
  useBrowserZone(browser);
  describe.each([SEOUL, NY])("학교 %s의 날로 가른다", (zone) => {
    beforeEach(() => setSchoolTimeSetting({ timezone: zone }));
    dayCases(zone);
  });
});

describe("screenDaysApart", () => {
  useBrowserZone(SEOUL);
  test("자정을 넘은 횟수를 센다", () => {
    expect(screenDaysApart(at(SEOUL, "2026-12-21 23:59"), at(SEOUL, "2026-12-22 00:01"))).toBe(1);
    expect(screenDaysApart(at(SEOUL, "2026-12-22 00:01"), at(SEOUL, "2026-12-22 23:59"))).toBe(0);
    expect(screenDaysApart(at(SEOUL, "2026-12-31 12:00"), at(SEOUL, "2027-01-01 12:00"))).toBe(1);
    expect(screenDaysApart("x", at(SEOUL, "2027-01-01 12:00"))).toBeNaN();
  });
  test("학교 시간대를 저장하면 학교의 날로 센다", () => {
    // 서울 12/22 13:00과 14:30은 뉴욕에서 12/21 23:00과 12/22 00:30이다
    const [a, b] = [at(SEOUL, "2026-12-22 13:00"), at(SEOUL, "2026-12-22 14:30")];
    expect(screenDaysApart(a, b)).toBe(0);
    setSchoolTimeSetting({ timezone: NY });
    expect(screenDaysApart(a, b)).toBe(1);
  });
});
