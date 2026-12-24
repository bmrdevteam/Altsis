/**
 * 양식 판정(요일마다 회차·날짜 칸 제한)의 서버 답. 같은 골든을 화면 시험
 * (frontend/src/pages/boards/altBoard/formZoneParity.test.ts)이 견준다 — 서버와 화면이 같은 답을 내야 한다.
 * 골든에는 참·거짓·열쇠·ISO 시각만 있다(Intl이 적는 글은 없다).
 */
import fs from "node:fs";
import path from "node:path";
import { estimateWeekdayOccurrenceCount, getOpenOccurrences, listOccurrences } from "../../src/services/weekdaySchedule.js";
import { dateRuleError } from "../../src/utils/dateRule.js";

const golden = JSON.parse(fs.readFileSync(path.join(__dirname, "__fixtures__", "formZoneParity.golden.json"), "utf8"));

describe("양식 판정 골든(서버)", () => {
  test("요일마다 회차: 창·회차 수·지금 열린 회차", () => {
    for (const { zone, form, windows, count, open } of golden.occurrences) {
      const target = golden.forms[form];
      expect([zone, form, listOccurrences(target, zone).map((o) => [o.index, o.key, o.windowStart.toISOString(), o.windowEnd.toISOString(), o.dayOfWeek])]).toEqual([zone, form, windows]);
      expect(estimateWeekdayOccurrenceCount(target, zone)).toBe(count);
      expect(golden.nows.map((now) => getOpenOccurrences(target, new Date(now), zone).map((o) => o.key))).toEqual(open);
    }
  });

  test("날짜 칸: 이 날짜를 지금 낼 수 있는가", () => {
    for (const { zone, rule, now, refused } of golden.rules) {
      const field = { label: "날짜", validation: golden.ruleSet[rule] };
      const mine = golden.days.map((day) => (dateRuleError(field, day, new Date(now), zone) ? 1 : 0)).join("");
      expect([zone, rule, now, mine]).toEqual([zone, rule, now, refused]);
    }
  });

  test("시간대를 주지 않으면 서울이다", () => {
    for (const [index, target] of golden.forms.entries()) {
      const seoul = golden.occurrences.find((item) => item.zone === "Asia/Seoul" && item.form === index);
      expect(listOccurrences(target).map((o) => o.key)).toEqual(seoul.windows.map((w) => w[1]));
    }
  });
});
