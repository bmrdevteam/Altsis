/**
 * 문서 날짜와 내보낸 파일의 날짜·시각(T7).
 *  - 시간대를 저장하지 않은 학원: 옮기기 전의 식과 같은 답 — 브라우저 시간대 세 곳에서.
 *    Intl이 적는 글은 얼려 두지 않고 옛 식을 여기에서 돌려 견준다(실행 환경마다 글이 다르다).
 *  - 저장한 학원: 브라우저가 어디든 학교 시각으로 같은 답.
 */
import i18n from "i18n";
import { intlLocale } from "i18n/format";
import { setSchoolTimeSetting, zonedParts } from "i18n/schoolTime";
import { BROWSER_ZONES, useBrowserZone } from "i18n/testing/fixtures/browserZone";
import { csvDateTime } from "pages/boards/altBoard/sheetCsv";
import { surveyCsvDate } from "pages/boards/survey/surveyCsv";
import { shortDate } from "./docUi";

/* ── 옮기기 전의 식(docUi.tsx · sheetCsv.ts · SurveyResults.tsx에 있던 그대로) ── */
const oldShortDate = (value?: string) => {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString(intlLocale(), { timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric" });
};
const oldCsvDateTime = (value: string | Date) => {
  const d = new Date(value);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const oldSurveyDate = (value: string) => new Date(value).toLocaleString("ko-KR");

// 해가 바뀌는 앞뒤, 서울·뉴욕의 날짜가 갈리는 시각, 뉴욕 서머타임이 바뀌는 날, 틀린 값
const INSTANTS = [
  "2026-12-31T14:59:59.000Z",
  "2026-12-31T15:00:00.000Z",
  "2027-01-01T03:00:00.000Z",
  "2027-01-01T05:00:00.000Z",
  "2026-03-08T06:59:00.000Z",
  "2026-03-08T07:00:00.000Z",
  "2026-11-01T05:30:00.000Z",
  "2026-06-15T00:30:00.000Z",
  "2026-12-25T09:05:00.000Z",
  "틀린 날짜",
];

afterEach(async () => {
  setSchoolTimeSetting(null);
  await i18n.changeLanguage("ko");
});

describe.each(BROWSER_ZONES)("브라우저 %s", (zone) => {
  useBrowserZone(zone);

  test.each(["ko", "en"])("시간대를 저장하지 않은 학원은 전과 같다(%s)", async (lang) => {
    await i18n.changeLanguage(lang);
    setSchoolTimeSetting(null);
    for (const at of INSTANTS) {
      expect(shortDate(at)).toBe(oldShortDate(at));
      expect(csvDateTime(at)).toBe(oldCsvDateTime(at));
      expect(surveyCsvDate(at)).toBe(oldSurveyDate(at));
    }
    expect(shortDate(undefined)).toBe("");
    expect(csvDateTime(new Date(INSTANTS[0]))).toBe(oldCsvDateTime(new Date(INSTANTS[0])));
  });

  test("서울을 저장한 학원의 문서 날짜도 전과 같다", () => {
    setSchoolTimeSetting({ timezone: "Asia/Seoul" });
    for (const at of INSTANTS) expect(shortDate(at)).toBe(oldShortDate(at));
  });

  test("저장한 학원은 브라우저가 어디든 학교 시각이다", () => {
    setSchoolTimeSetting({ timezone: "America/New_York" });
    // 발급번호의 연도(서버 services/docIssue.js issueYear)와 같은 해: 뉴욕은 아직 2026년, 서울은 2027년
    expect(shortDate("2027-01-01T03:00:00.000Z")).toContain("2026");
    expect(zonedParts("2027-01-01T03:00:00.000Z", "America/New_York").year).toBe(2026);
    expect(csvDateTime("2027-01-01T03:00:00.000Z")).toBe("2026-12-31 22:00");
    expect(csvDateTime("2026-03-08T07:00:00.000Z")).toBe("2026-03-08 03:00");
    for (const at of INSTANTS.slice(0, -1)) {
      expect(shortDate(at)).toBe(new Date(at).toLocaleDateString(intlLocale(), { timeZone: "America/New_York", year: "numeric", month: "numeric", day: "numeric" }));
      expect(surveyCsvDate(at)).toBe(new Date(at).toLocaleString("ko-KR", { timeZone: "America/New_York" }));
    }
    setSchoolTimeSetting({ timezone: "Asia/Seoul" });
    expect(shortDate("2027-01-01T03:00:00.000Z")).toContain("2027");
    expect(csvDateTime("2027-01-01T03:00:00.000Z")).toBe("2027-01-01 12:00");
  });
});
