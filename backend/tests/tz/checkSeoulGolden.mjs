/**
 * 서울 골든을 이 프로세스의 시간대에서 다시 견준다. jest 안에서는 TZ를 바꿀 수 없어,
 * tests/services/serverZoneGolden.test.js가 `TZ=<시간대> node checkSeoulGolden.mjs`로 시간대마다 띄운다.
 * 어긋나면 첫 자리를 찍고 1로 끝난다.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { occurrenceDateKey, occurrenceOn, recurrenceSpans } from "../../src/utils/calendarRecurrence.js";
import { firstWeeklyBlockSpan } from "../../src/services/timetableEventTime.js";
import { adjustRecurringEventDates, shiftEventByDays, startWindow, startsWithinDays } from "../../src/services/seasonCalendarCopy.js";
import { renderMerge } from "../../src/utils/mergeEngine.js";
import { parseDateOnly } from "../../src/utils/timetableSlots.js";
import { backupStamp, compactStamp } from "../../src/utils/zonedStamp.js";
import { SUBMITTED_AT_FILTER_KEY, rowMatchesFieldFilters, rowMatchesKeyword } from "../../src/utils/sheetApprovalList.js";
import { dateRuleError } from "../../src/utils/dateRule.js";
import { readCsvDate } from "../../src/services/sheetCsvImport.js";
import { searchEventTimeText, searchTimeColumns, searchTimeText } from "../../src/services/alterSearchSql.js";
import { wallDateTime, wallRangeEdge } from "../../src/alter/tools/lib/wallTime.js";
import * as st from "../../src/utils/schoolTime.js";
import * as ws from "../../src/services/weekdaySchedule.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (dir, name) => JSON.parse(fs.readFileSync(path.join(here, "..", dir, "__fixtures__", name), "utf8"));
const iso = (value) => (value instanceof Date ? (Number.isNaN(value.getTime()) ? "Invalid" : value.toISOString()) : value);
const pair = (span) => (span ? [iso(span.start), iso(span.end)] : null);
const copy = (value) => JSON.parse(JSON.stringify(value));
const seoulServer = new Date(2026, 0, 1).getTimezoneOffset() === -540;
let compared = 0;
const same = (actual, expected, where) => {
  compared += 1;
  assert.deepEqual(actual, expected, where);
};

const recurrence = read("utils", "calendarRecurrence.golden.json");
for (const [index, { event, from, to, max, spans }] of recurrence.cases.entries()) {
  same(recurrenceSpans(copy(event), new Date(from), new Date(to), max ? { max } : undefined).map(pair), spans, `회차 ${index}`);
}
for (const [value, fromDate, fromText] of recurrence.keys) {
  const raw = value === "__undefined__" ? undefined : value;
  same(occurrenceDateKey(fromText === null ? raw : new Date(raw)), fromDate, `날짜 열쇠 ${value}`);
}
const events = [...new Map(recurrence.cases.map((item) => [JSON.stringify(item.event), item.event])).values()];
for (const [index, key, byKey] of recurrence.on) same(pair(occurrenceOn(copy(events[index]), key)), byKey, `그날의 회차 ${index} ${key}`);

for (const [periodStart, periodEnd, rawDay, start, end, expected] of read("services", "timetableEventTime.golden.json").blocks) {
  const weekday = rawDay === "__undefined__" ? undefined : rawDay;
  same(pair(firstWeeklyBlockSpan({ periodStart: new Date(periodStart), periodEnd: new Date(periodEnd), weekday, start, end })), expected?.includes("Invalid") ? null : expected, `시간표 ${periodStart} ${rawDay} ${start}`);
}

const season = read("services", "seasonCalendarCopy.golden.json");
for (const [event, periodStart, periodEnd, expected] of season.adjusted) {
  const out = adjustRecurringEventDates(copy(event), new Date(periodStart), new Date(periodEnd));
  same(out ? [iso(out.start), iso(out.end), iso(out.recurrence.endDate)] : null, expected ? [expected.start, expected.end, expected.recurrence.endDate] : null, `학기 복사 ${event._id}`);
}
for (const [event, sourceStart, newStart, start, end] of season.shifted) {
  const out = shiftEventByDays(copy(event), (new Date(newStart).getTime() - new Date(sourceStart).getTime()) / 86400000);
  same([iso(out.start), iso(out.end)], [start, end], `일정 옮기기 ${event._id}`);
}

// 학기 복사의 기간 경계: 날짜끼리 견준다(마지막 날 저녁·첫날 새벽의 일정이 든다). 기대값은 손으로 적은 표다.
const boundary = read("services", "seasonCopyBoundary.cases.json");
for (const [name, zone, event, periodStart, periodEnd, , expected] of boundary.adjust) {
  const out = adjustRecurringEventDates(copy(event), new Date(periodStart), new Date(periodEnd), zone);
  same(out ? iso(out.start) : null, expected, `학기 복사 경계 ${name}`);
}
for (const [name, zone, event, from, to, , expected] of boundary.within) {
  const days = from ? { from, to } : { to };
  same(startsWithinDays(event, days, zone), expected, `기간 안 ${name}`);
  const window = startWindow(days);
  const at = Date.parse(event.start);
  if (expected) same(at <= window.$lte.getTime() && (!window.$gte || at >= window.$gte.getTime()), true, `후보 조건 ${name}`);
}

const camel = (code) => code.toLowerCase().replace(/_(.)/g, (_, letter) => letter.toUpperCase());
for (const [index, [validation, value, now, expected]] of read("services", "dateRuleError.golden.json").rules.entries()) {
  const error = dateRuleError({ label: "날", validation }, value, new Date(now));
  same(error ? camel(error.code) : null, expected, `날짜 제한 ${index}`);
}

const merge = read("utils", "mergeDates.golden.json");
const fields = [{ _id: "f1", label: "날짜", type: "date" }, { _id: "f2", label: "시각", type: "text" }];
// 시간대 없는 자유 꼴 글과 오프셋이 붙은 자유 꼴 글은 예전부터 서버 시간대로 읽는다 — 서울 서버에서만 견준다.
const zoneFree = (text) => typeof text !== "string" || /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/.test(text) || !/\d/.test(text);
const offsetText = (text) => typeof text === "string" && /GMT|Z$/.test(text) && !/^\d{4}-/.test(text);
for (const [body, rows, expected] of merge.merges) {
  if (seoulServer || zoneFree(rows[0].data.f1)) same(renderMerge(body, rows, fields).content, expected, `병합 ${rows[0].data.f1}`);
}
for (const [value, year, expected] of merge.parses) {
  if (!seoulServer && offsetText(value)) continue;
  const input = typeof value === "object" && value ? new Date(value.$date) : value;
  same(parseDateOnly(input, year)?.toISOString() ?? null, expected, `날짜 읽기 ${JSON.stringify(value)}`);
}
for (const [at, compact, backup] of read("utils", "zonedStamp.golden.json").stamps) {
  same([compactStamp(new Date(at)), backupStamp(Date.parse(at))], [compact, backup], `파일 이름 시각 ${at}`);
}

// 기록 CSV의 제출일(T7): 서버 현지 시각으로 읽던 것을 학교 시간대로 — 서울 서버가 읽던 순간과 같다.
for (const [text, expected] of read("services", "sheetCsvDate.golden.json").cases) {
  same([iso(readCsvDate(text)), iso(readCsvDate(text, "Asia/Seoul"))], [expected, expected], `CSV 제출일 ${text}`);
}

// 통합 검색 표의 시각 칸(T7): 서울을 상수로 쓰던 옛 식을 돌려 견준다. 시간대를 주지 않거나 서울을 주면 글자까지 같다.
const OLD_SEARCH_PARTS = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const oldSearchTimeText = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return value ? String(value) : "";
  const p = Object.fromEntries(OLD_SEARCH_PARTS.formatToParts(date).map((one) => [one.type, one.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
};
const searchInstants = [undefined, null, "", "틀린 글", 0, "2026-12-18T19:45:00.000Z", new Date("2026-12-31T15:00:00.000Z"), "2026-12-31T14:59:59.999Z", "2026-03-08T07:00:00Z", "1999-01-01T00:00:00Z", 1798000000000];
for (let ms = Date.UTC(2025, 11, 30); ms < Date.UTC(2027, 0, 3); ms += 7 * 3600000 + 13 * 60000) searchInstants.push(new Date(ms));
for (const value of searchInstants) {
  same([searchTimeText(value), searchTimeText(value, "Asia/Seoul")], [oldSearchTimeText(value), oldSearchTimeText(value)], `검색 표 시각 ${iso(value)}`);
}
const searchColumns = [{ name: "created_at", type: "TEXT", comment: "만든 시각(한국)" }, { name: "title", type: "TEXT", comment: "제목" }];
same([searchTimeColumns(searchColumns) === searchColumns, searchTimeColumns(searchColumns, "Asia/Seoul") === searchColumns], [true, true], "검색 표 칸 설명(서울은 그대로)");

// 일정 표의 시작·끝(String(Date)로 적어 서버 시간대에 기대던 자리): 서버가 어디서 돌든 같은 글이다. 손으로 적은 기대값이다.
const SEARCH_EVENT_CASES = [
  ["2026-12-24T01:00:00.000Z", false, "2026-12-24 10:00", "2026-12-23 20:00"],
  ["2026-12-24T00:00:00.000Z", false, "2026-12-24 09:00", "2026-12-23 19:00"],
  ["2026-12-24T00:00:00.000Z", true, "2026-12-24", "2026-12-24"],
  ["2026-12-23T15:00:00.000Z", true, "2026-12-24", "2026-12-23"],
  ["2026-12-31T15:30:00.000Z", false, "2027-01-01 00:30", "2026-12-31 10:30"],
  ["2026-03-08T07:00:00.000Z", false, "2026-03-08 16:00", "2026-03-08 03:00"],
];
for (const [at, allDay, seoul, newYork] of SEARCH_EVENT_CASES) {
  same([searchEventTimeText(new Date(at), allDay), searchEventTimeText(at, allDay, "Asia/Seoul"), searchEventTimeText(new Date(at), allDay, "America/New_York")], [seoul, seoul, newYork], `검색 일정 표 ${at} ${allDay}`);
}
same([searchEventTimeText(undefined, true), searchEventTimeText(null, false), searchEventTimeText("틀린 글", true)], ["", "", "틀린 글"], "검색 일정 표 빈 값");

// 기간의 끝(T7: 하루 정리·감사 로그): 「그날 0시 + 24시간 - 1ms」로 세던 것을 「그날의 마지막 순간」으로 — 서울은 같은 순간이다.
for (let day = "2025-12-28"; day < "2027-01-05"; day = st.addDays(day, 1)) {
  const old = new Date(wallDateTime(day, "00:00").getTime() + 86400000 - 1);
  same([iso(wallRangeEdge(day, "end")), iso(wallRangeEdge(day, "end", { timeZone: "Asia/Seoul" })), iso(st.endOfDayUtc(day))], [iso(old), iso(old), iso(old)], `기간 끝 ${day}`);
}

// 제출일 검색은 Intl이 적는 글에 기대고 그 글은 Node의 ICU 판마다 다르다 — 얼린 값 대신 서울을 상수로 쓰던 옛 식을 돌려 견준다.
const OLD_SUBMITTED_LABEL = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Seoul" });
const oldKeywordMatch = (submittedAt, keyword) => {
  const date = new Date(submittedAt);
  const kw = keyword.trim().toLowerCase();
  return date.toISOString().toLowerCase().includes(kw) || OLD_SUBMITTED_LABEL.format(date).toLowerCase().includes(kw);
};
const approval = read("utils", "sheetApprovalDates.golden.json");
const approvalFields = [{ _id: "d1", label: "날", type: "date" }, { _id: "t1", label: "글", type: "text" }];
for (const [index, item] of approval.rows.entries()) {
  const row = { _submittedAt: item.asDate ? new Date(item.submittedAt) : item.submittedAt, data: { d1: item.cell } };
  same(approval.keywords.map((kw) => rowMatchesKeyword({ ...row, data: {} }, kw, [])), approval.keywords.map((kw) => oldKeywordMatch(item.submittedAt, kw)), `제출일 검색 ${index}`);
  same(item.ranges.map((range) => rowMatchesFieldFilters(row, {}, { [SUBMITTED_AT_FILTER_KEY]: range }, approvalFields)), item.submitted, `제출일 필터 ${index}`);
  same(item.cellRanges.map((range) => rowMatchesFieldFilters(row, {}, { d1: range }, approvalFields)), item.cells, `날짜 칸 필터 ${index}`);
}

// 요일 회차 헬퍼(T0 골든). 옛 구현이 틀렸던 서머타임 네 날은 견주지 않는다(weekdayScheduleTime.golden.test.js와 같다).
const weekday = read("services", "weekdayScheduleTime.golden.json");
const OLD_WAS_WRONG = new Set(["America/New_York 2026-3-8", "America/New_York 2026-11-1", "Europe/Berlin 2026-3-29", "Europe/Berlin 2026-10-25"]);
for (const [zone, ms, expected] of weekday.parts) same(ws.getZonedParts(new Date(ms), zone), expected, `회차 parts ${zone} ${ms}`);
for (const [ms, expected, fromText] of weekday.defaults) same([ws.getZonedParts(new Date(ms)), ws.getZonedParts(new Date(ms).toISOString())], [expected, fromText], `회차 parts 기본 ${ms}`);
for (const [zone, wall, expected] of weekday.toUtc) {
  if (!OLD_WAS_WRONG.has(`${zone} ${wall[0]}-${wall[1]}-${wall[2]}`)) same(ws.zonedLocalToUtc(...wall, zone).toISOString(), expected, `회차 벽시계 ${zone} ${wall}`);
}
for (const [wall, expected] of weekday.toUtcDefault) same(ws.zonedLocalToUtc(...wall).toISOString(), expected, `회차 벽시계 기본 ${wall}`);
for (const [args, expected] of weekday.addCal) same(ws.addCalendarDays(...args), expected, `회차 날 더하기 ${args}`);
for (const [form, expected] of weekday.occurrences) same(copy(ws.listOccurrences(form)), expected, "회차 목록");

// 양식 판정(T5): 회차 창·열린 회차·날짜 칸 제한을 학교 시간대마다. 화면 시험(frontend …/altBoard/formZoneParity.test.ts)이 같은 골든을 견준다.
const parity = read("services", "formZoneParity.golden.json");
for (const { zone, form, windows, count, open } of parity.occurrences) {
  const target = parity.forms[form];
  same(ws.listOccurrences(target, zone).map((o) => [o.index, o.key, iso(o.windowStart), iso(o.windowEnd), o.dayOfWeek]), windows, `양식 회차 ${zone} ${form}`);
  same([ws.estimateWeekdayOccurrenceCount(target, zone), parity.nows.map((now) => ws.getOpenOccurrences(target, new Date(now), zone).map((o) => o.key))], [count, open], `양식 열린 회차 ${zone} ${form}`);
}
for (const { zone, rule, now, refused } of parity.rules) {
  const field = { label: "날짜", validation: parity.ruleSet[rule] };
  same(parity.days.map((day) => (dateRuleError(field, day, new Date(now), zone) ? 1 : 0)).join(""), refused, `양식 날짜 칸 ${zone} ${rule} ${now}`);
}

// 학교 시간대 헬퍼: 캐시로 셈한 값이 Intl로 바로 잰 값과 같고, 서머타임 규칙이 서버 시간대와 무관하다.
const ZONES = ["Asia/Seoul", "UTC", "America/New_York", "Europe/Berlin", "Asia/Kolkata", "Pacific/Auckland", "Africa/Casablanca", "Australia/Lord_Howe"];
const WEEKDAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
for (const zone of ZONES) {
  const direct = new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short", hourCycle: "h23" });
  for (let hour = 0; hour < 24 * 800; hour += 5) {
    const at = new Date(Date.UTC(2025, 6, 1, hour, 17, 41, 500));
    const bag = Object.fromEntries(direct.formatToParts(at).map((part) => [part.type, part.value]));
    const expected = { year: +bag.year, month: +bag.month, day: +bag.day, hour: +bag.hour % 24, minute: +bag.minute, second: +bag.second, weekday: WEEKDAYS[bag.weekday] };
    same(st.zonedParts(at, zone), expected, `zonedParts ${zone} ${at.toISOString()}`);
  }
  for (let day = 0; day < 800; day += 1) {
    for (const time of ["00:00", "01:30", "02:30", "03:00", "12:15", "23:59"]) {
      const dateKey = st.addDays("2025-07-01", day);
      const utc = st.wallToUtc(dateKey, time, zone);
      const back = st.zonedParts(utc, zone);
      const wall = `${st.dayKey(utc, zone)} ${String(back.hour).padStart(2, "0")}:${String(back.minute).padStart(2, "0")}`;
      // 되읽으면 같은 벽시계이거나(유효한 시각), 없는 시각이라 더 늦은 다음 유효 시각이다.
      compared += 1;
      assert.ok(wall >= `${dateKey} ${time}`, `벽시계 되읽기 ${zone} ${dateKey} ${time} → ${wall}`);
      if (zone === "Asia/Seoul" || zone === "UTC" || zone === "Asia/Kolkata") assert.equal(wall, `${dateKey} ${time}`);
    }
  }
}
const wallIso = (dateKey, time, zone) => st.wallToUtc(dateKey, time, zone).toISOString();
same(wallIso("2026-03-08", "02:30", "Asia/Seoul"), "2026-03-07T17:30:00.000Z", "서울 고정 +9");
same(["01:59", "02:30", "03:00", "03:30"].map((time) => wallIso("2026-03-08", time, "America/New_York")), ["2026-03-08T06:59:00.000Z", "2026-03-08T07:00:00.000Z", "2026-03-08T07:00:00.000Z", "2026-03-08T07:30:00.000Z"], "뉴욕 없는 시각");
same(["01:00", "01:30", "02:00"].map((time) => wallIso("2026-11-01", time, "America/New_York")), ["2026-11-01T05:00:00.000Z", "2026-11-01T05:30:00.000Z", "2026-11-01T07:00:00.000Z"], "뉴욕 겹치는 시각");
same([wallIso("2026-03-29", "02:30", "Europe/Berlin"), wallIso("2026-10-25", "02:30", "Europe/Berlin")], ["2026-03-29T01:00:00.000Z", "2026-10-25T00:30:00.000Z"], "베를린");
same([st.endOfDayUtc("2026-03-08", "America/New_York") - st.startOfDayUtc("2026-03-08", "America/New_York") + 1, st.endOfDayUtc("2026-11-01", "America/New_York") - st.startOfDayUtc("2026-11-01", "America/New_York") + 1], [23 * 3600000, 25 * 3600000], "하루 길이");
same([st.dateOnlyKey(new Date("2026-12-24T00:00:00.000Z"), "America/New_York"), st.dateOnlyKey(new Date("2026-12-24T00:00:00.001Z"), "America/New_York"), st.dateOnlyKey(new Date("2026-12-23T20:00:00.000Z"))], ["2026-12-24", "2026-12-23", "2026-12-24"], "Date에 담긴 날짜");
same([st.offsetMinutes(new Date("2026-07-01T00:00:00Z")), st.offsetMinutes(new Date("2026-01-15T14:00:00Z"), "America/New_York"), st.offsetMinutes(new Date("2026-07-15T13:00:00Z"), "America/New_York")], [540, -300, -240], "오프셋");

// Alter의 날짜·시각 함수(도구의 벽시계 읽기·쓰기, 날짜 말 풀이, 루틴 셈): 학교 시간대를 넣기 전에 뜬 서울 골든과 같다.
// 시간대를 넘기지 않은 호출은 서울이다 — 시간대를 저장하지 않은 학원의 Alter가 한 글자·한 시각도 달라지지 않는 근거.
const alterModules = {
  wallTime: await import("../../src/alter/tools/lib/wallTime.js"),
  koDates: await import("../../src/alter/core/koDates.js"),
  enDates: await import("../../src/alter/core/enDates.js"),
  givenYears: await import("../../src/alter/core/givenYears.js"),
  weekendFacts: await import("../../src/alter/core/weekendFacts.js"),
  time: await import("../../src/alter/core/time.js"),
};
const revive = (value) => {
  if (!value || typeof value !== "object") return value;
  if (value.$d) return new Date(value.$d === "Invalid" ? NaN : value.$d);
  if (value.$u) return undefined;
  return Array.isArray(value) ? value.map(revive) : Object.fromEntries(Object.entries(value).map(([key, one]) => [key, revive(one)]));
};
const freeze = (value) =>
  JSON.parse(
    JSON.stringify(value === undefined ? { $u: 1 } : value, function mark(key, one) {
      if (this[key] instanceof Date) return { $d: iso(this[key]) };
      return one === undefined ? { $u: 1 } : one;
    })
  );
const alterGolden = JSON.parse(fs.readFileSync(path.join(here, "__fixtures__", "alterSeoul.golden.json"), "utf8"));
for (const [index, { m, fn, args, out }] of alterGolden.cases.entries()) {
  let got;
  try {
    got = alterModules[m][fn](...revive(args));
  } catch (err) {
    got = { $throw: String(err.message) };
  }
  same(freeze(got), out, `Alter ${m}.${fn} #${index} ${JSON.stringify(args).slice(0, 120)}`);
}

console.log(`ok ${compared} (${Intl.DateTimeFormat().resolvedOptions().timeZone})`);
