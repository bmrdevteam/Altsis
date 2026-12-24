/**
 * 서버와 화면이 같은 판정을 내는지: 「이번 회차가 무엇인가」「지금 응답할 수 있는가」「이 날짜가 허용 범위인가」.
 * 서버가 낸 답(backend/tests/services/__fixtures__/formZoneParity.golden.json — 서버 시험도 같은 파일을 견준다)을
 * 화면 함수가 브라우저 시간대 세 곳에서 그대로 내는지 본다.
 *  - 시간대를 저장한 학원: 브라우저가 어디든 서버와 같다.
 *  - 저장하지 않은 학원: 요일마다 회차는 서버처럼 서울로 센다. 날짜 칸의 「고를 수 있는 시간」은 브라우저 시각이라
 *    서울 브라우저에서만 서버(서울)와 같다 — 해외 브라우저에서는 다를 수 있고, 전부터 그랬다.
 */
import fs from "fs";
import path from "path";
import { BROWSER_ZONES, useBrowserZone } from "i18n/testing/fixtures/browserZone";
import { setSchoolTimeSetting } from "i18n/schoolTime";
import type { TAltForm } from "types/altForm";
import { dateRangeError } from "./CommitDateInput";
import { dayKeyWeekday, isOutsideDateWindow, selectableDayKeys, TDateWindow } from "./formDates";
import { estimateWeekdayOccurrenceCount, getOpenOccurrences, listOccurrences } from "./weekdaySchedule";

type Rule = TDateWindow & { allowedDays?: number[] };
type Golden = {
  zones: string[];
  forms: Pick<TAltForm, "settings">[];
  nows: string[];
  occurrences: { zone: string; form: number; windows: [number, string, string, string, number][]; count: number; open: string[][] }[];
  ruleSet: Rule[];
  days: string[];
  rules: { zone: string; rule: number; now: string; refused: string }[];
};
const golden: Golden = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../../../../../backend/tests/services/__fixtures__/formZoneParity.golden.json"), "utf8")
);

/** 화면(AltFormRenderer)의 날짜 칸 검사와 같은 차례: 시작·끝 → 요일 → 고를 수 있는 시간 */
const refusedOnScreen = (rule: Rule, day: string, now: Date): boolean =>
  Boolean(dateRangeError(day, rule.minDate, rule.maxDate)) ||
  Boolean(rule.allowedDays && rule.allowedDays.length < 7 && !rule.allowedDays.includes(dayKeyWeekday(day))) ||
  isOutsideDateWindow(day, rule, now);

const windowsOf = (form: Pick<TAltForm, "settings">) =>
  listOccurrences(form).map((o) => [o.index, o.key, o.windowStart.toISOString(), o.windowEnd.toISOString(), o.dayOfWeek]);

afterEach(() => setSchoolTimeSetting(null));

describe.each(BROWSER_ZONES)("브라우저 %s", (browser) => {
  useBrowserZone(browser);

  test.each(golden.zones)("%s 학교: 요일마다 회차가 서버와 같다", (zone) => {
    setSchoolTimeSetting({ timezone: zone });
    for (const item of golden.occurrences.filter((entry) => entry.zone === zone)) {
      const form = golden.forms[item.form];
      expect([item.form, windowsOf(form)]).toEqual([item.form, item.windows]);
      expect(estimateWeekdayOccurrenceCount(form.settings)).toBe(item.count);
      expect(golden.nows.map((now) => getOpenOccurrences(form, new Date(now)).map((o) => o.key))).toEqual(item.open);
    }
  });

  test.each(golden.zones)("%s 학교: 날짜 칸 판정이 서버와 같다", (zone) => {
    setSchoolTimeSetting({ timezone: zone });
    for (const item of golden.rules.filter((entry) => entry.zone === zone)) {
      const rule = golden.ruleSet[item.rule];
      const now = new Date(item.now);
      const mine = golden.days.map((day) => (refusedOnScreen(rule, day, now) ? 1 : 0)).join("");
      expect([item.rule, item.now, mine]).toEqual([item.rule, item.now, item.refused]);
      // 고를 수 있다고 보여 준 날짜는 서버도 받는다(요일 제한은 화면이 따로 막는다)
      const refused = (day: string) => item.refused[golden.days.indexOf(day)] === "1";
      const allowedDay = (day: string) => !rule.allowedDays || rule.allowedDays.includes(dayKeyWeekday(day));
      for (const day of selectableDayKeys(rule, now)) {
        if (golden.days.includes(day) && allowedDay(day)) expect([item.rule, item.now, day, refused(day)]).toEqual([item.rule, item.now, day, false]);
      }
    }
  });

  test("저장하지 않은 학원: 요일마다 회차는 서버처럼 서울로 센다", () => {
    for (const item of golden.occurrences.filter((entry) => entry.zone === "Asia/Seoul")) {
      const form = golden.forms[item.form];
      expect([item.form, windowsOf(form)]).toEqual([item.form, item.windows]);
      expect(golden.nows.map((now) => getOpenOccurrences(form, new Date(now)).map((o) => o.key))).toEqual(item.open);
    }
  });

  test("저장하지 않은 학원: 날짜 칸은 브라우저 시각이다 — 서울 브라우저에서 서버(서울)와 같다", () => {
    const rows = golden.rules.filter((entry) => entry.zone === browser);
    expect(rows.length > 0).toBe(browser !== "UTC"); // 골든에 그 시간대가 있을 때만 견준다
    for (const item of rows) {
      const rule = golden.ruleSet[item.rule];
      const mine = golden.days.map((day) => (refusedOnScreen(rule, day, new Date(item.now)) ? 1 : 0)).join("");
      expect([item.rule, item.now, mine]).toEqual([item.rule, item.now, item.refused]);
    }
  });
});
