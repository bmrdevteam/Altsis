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
import { adjustRecurringEventDates, shiftEventByDays } from "../../src/services/seasonCalendarCopy.js";
import { renderMerge } from "../../src/utils/mergeEngine.js";
import { parseDateOnly } from "../../src/utils/timetableSlots.js";
import { backupStamp, compactStamp } from "../../src/utils/zonedStamp.js";
import { SUBMITTED_AT_FILTER_KEY, rowMatchesFieldFilters, rowMatchesKeyword } from "../../src/utils/sheetApprovalList.js";
import { dateRuleError } from "../../src/utils/dateRule.js";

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
  same(pair(firstWeeklyBlockSpan({ periodStart: new Date(periodStart), periodEnd: new Date(periodEnd), weekday, start, end })), expected, `시간표 ${periodStart} ${rawDay} ${start}`);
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

const approval = read("utils", "sheetApprovalDates.golden.json");
const approvalFields = [{ _id: "d1", label: "날", type: "date" }, { _id: "t1", label: "글", type: "text" }];
for (const [index, item] of approval.rows.entries()) {
  const row = { _submittedAt: item.asDate ? new Date(item.submittedAt) : item.submittedAt, data: { d1: item.cell } };
  same(approval.keywords.map((kw) => rowMatchesKeyword({ ...row, data: {} }, kw, [])), item.keyword, `제출일 검색 ${index}`);
  same(item.ranges.map((range) => rowMatchesFieldFilters(row, {}, { [SUBMITTED_AT_FILTER_KEY]: range }, approvalFields)), item.submitted, `제출일 필터 ${index}`);
  same(item.cellRanges.map((range) => rowMatchesFieldFilters(row, {}, { d1: range }, approvalFields)), item.cells, `날짜 칸 필터 ${index}`);
}

console.log(`ok ${compared} (${Intl.DateTimeFormat().resolvedOptions().timeZone})`);
