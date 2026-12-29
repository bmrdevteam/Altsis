import assert from "node:assert/strict";
import { test } from "node:test";
import {
  TIME_ZONE_HOMES,
  checkTimeZone,
  countTimeZone,
  countTimeZoneKinds,
  isTimeZoneTarget,
  lowerTimeZoneBaseline,
  sumByArea,
} from "./timeZone.mjs";

const only = (kind, count) => (text) => {
  const kinds = countTimeZoneKinds(text);
  assert.equal(kinds[kind], count, `${kind}: ${text}`);
  assert.equal(countTimeZone(text), count, `합: ${text}`);
};

test("검사 대상은 서버·화면 코드이고 집·시험·측정 코드는 뺀다", () => {
  assert.equal(isTimeZoneTarget("backend/src/services/boards.js"), true);
  assert.equal(isTimeZoneTarget("frontend/src/components/calendarV2/view/Month.tsx"), true);
  assert.equal(isTimeZoneTarget("backend/src/alter/core/time.js"), true);
  for (const home of TIME_ZONE_HOMES) assert.equal(isTimeZoneTarget(home), false);
  assert.equal(isTimeZoneTarget("backend/src/alter/eval/live/run.js"), false);
  assert.equal(isTimeZoneTarget("backend/src/alter/tools/lib/__tests__/wallTime.test.js"), false);
  assert.equal(isTimeZoneTarget("frontend/src/i18n/schoolTime.test.ts"), false);
  assert.equal(isTimeZoneTarget("frontend/src/pages/guide/guideDocs.generated.ts"), false);
  assert.equal(isTimeZoneTarget("backend/tests/utils/schoolTime.test.js"), false);
  assert.equal(isTimeZoneTarget("frontend/src/i18n/locales/ko/common.json"), false);
});

test("서울을 박은 자리를 센다", () => {
  only("seoulName", 2)('const TZ = "Asia/Seoul"; f({ timeZone: "Asia/Seoul" });');
  only("seoulOffsetText", 1)("new Date(`${day}T00:00:00+09:00`)");
  only("seoulOffsetMath", 1)("const KST = 9 * 60 * 60 * 1000;");
  only("seoulOffsetMath", 1)("const minutes = utc + 9 * 60;");
  only("seoulOffsetMath", 1)("date.getTime() + 9*60*60*1000");
  only("kstConstant", 2)("const KST_OFFSET_MS = offset; const day = new Date(at + KST_OFFSET_MS);");
  only("kstConstant", 1)("at + KST_MS");
});

test("오프셋이 아닌 셈과 이름은 세지 않는다", () => {
  for (const text of [
    "const limit = 19 * 60;",
    "const span = 9 * 600;",
    "const ratio = 0.9 * 60;",
    "const ms = 90 * 60 * 1000;",
    "const zone = \"Asia/Tokyo\";",
    "const offset = \"+09:30\";",
    "const KST_LABEL = label; const makeKST = 1;",
  ]) {
    assert.equal(countTimeZone(text), 0, text);
  }
});

test("서버·브라우저 시간대에 기대는 자리를 센다", () => {
  only("setHours", 1)("start.setHours(0, 0, 0, 0);");
  only("localGetter", 6)("d.getDay(); d.getHours(); d.getMinutes(); d.getDate(); d.getMonth(); d.getFullYear();");
  only("utcDayKey", 1)("const today = new Date().toISOString().slice(0, 10);");
  only("utcDayKey", 1)('const today = now.toISOString().split("T")[0];');
  only("utcDayKey", 1)("const today = now\n  .toISOString()\n  .split('T')[0];");
  only("localeNoZone", 1)('date.toLocaleDateString("ko-KR", { month: "long" })');
  only("localeNoZone", 1)("date.toLocaleTimeString()");
  only("localeNoZone", 1)("a.toLocaleDateString(locale(), { day: format(b.toLocaleDateString(l, { timeZone: zone })) })");
});

test("시간대와 상관없는 읽기는 세지 않는다", () => {
  for (const text of [
    "d.getUTCDay(); d.getUTCHours(); d.getUTCDate(); d.getUTCFullYear(); d.setUTCHours(0, 0, 0, 0);",
    "d.getTime(); d.getSeconds(); d.getMilliseconds(); map.get(Day);",
    "now.toISOString(); now.toISOString().slice(0, 16); text.split(\"T\")[0];",
    'date.toLocaleDateString("ko-KR", { month: "long", timeZone: displayTimeZone() })',
    "date.toLocaleTimeString(intlLocale(), {\n  hour: \"2-digit\",\n  timeZone,\n})",
    "count.toLocaleString(); price.toLocaleString(\"ko-KR\")",
  ]) {
    assert.equal(countTimeZone(text), 0, text);
  }
});

test("주석은 세지 않고, 주소의 //는 주석이 아니다", () => {
  assert.equal(countTimeZone('// "Asia/Seoul"로 푼다\n/* d.getHours() +09:00 */\nconst a = 1;'), 0);
  assert.equal(countTimeZone("/**\n * 예: d.setHours(0)\n */\nconst a = d.getTime();"), 0);
  assert.equal(countTimeZone('const url = "https://example.com"; d.getDay();'), 1);
});

test("기준선보다 늘면 걸리고, 줄면 알리고, 0이 되면 알린다", () => {
  const baseline = { files: { "a.js": 2, "b.js": 1 } };
  const grown = checkTimeZone({ "a.js": 3, "b.js": 1 }, baseline, {});
  assert.equal(grown.errors.length, 1);
  assert.match(grown.errors[0], /a\.js: 시간대에 기대는 자리가 2곳에서 3곳으로/);
  assert.deepEqual(checkTimeZone({ "a.js": 2, "b.js": 1 }, baseline, {}), { errors: [], shrunk: [], gone: [] });
  assert.deepEqual(checkTimeZone({ "a.js": 1 }, baseline, {}), { errors: [], shrunk: ["a.js: 2 → 1"], gone: ["b.js"] });
});

test("기준선에 없는 파일은 0에서 시작한다", () => {
  const result = checkTimeZone({ "new.ts": 1 }, { files: {} }, {});
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /new\.ts: 시간대에 기대는 자리가 0곳에서 1곳으로/);
  assert.deepEqual(checkTimeZone({ "new.ts": 0 }, { files: {} }, {}).errors, []);
});

test("예외는 까닭이 있어야 하고 max까지만 허용한다", () => {
  const reason = "브라우저의 지금 시각을 보여 주는 시계 부품이라 학교 시간대로 고정하지 않는다.";
  const baseline = { files: { "a.js": 1 } };
  assert.deepEqual(checkTimeZone({ "a.js": 3 }, baseline, { files: { "a.js": { max: 3, reason } } }).errors, []);
  assert.equal(checkTimeZone({ "a.js": 4 }, baseline, { files: { "a.js": { max: 3, reason } } }).errors.length, 1);
  const noReason = checkTimeZone({ "a.js": 3 }, baseline, { files: { "a.js": { max: 3, reason: "필요함" } } });
  assert.match(noReason.errors[0], /예외에 근거가 없습니다/);
  // 예외의 max가 기준선보다 낮아도 기준선은 그대로다.
  assert.deepEqual(checkTimeZone({ "a.js": 1 }, baseline, { files: { "a.js": { max: 0, reason } } }).errors, []);
});

test("반영 PR: 대상 브랜치에 이미 있던 수이거나 PR 쪽이 상한 안이면 이 PR 탓이 아니다", () => {
  const baseline = { files: { "a.js": 1 } };
  assert.deepEqual(checkTimeZone({ "a.js": 3 }, baseline, {}, { targetCountOf: () => 3 }).errors, []);
  assert.deepEqual(checkTimeZone({ "a.js": 3 }, baseline, {}, { sourceCountOf: () => 1 }).errors, []);
  assert.equal(checkTimeZone({ "a.js": 3 }, baseline, {}, { targetCountOf: () => 2, sourceCountOf: () => 3 }).errors.length, 1);
  assert.equal(checkTimeZone({ "a.js": 3 }, baseline, {}, { targetCountOf: () => null }).errors.length, 1);
});

test("--update는 낮추기만 한다", () => {
  const baseline = { note: "n", files: { "a.js": 5, "b.js": 2, "gone.js": 3, "zero.js": 1 } };
  assert.deepEqual(lowerTimeZoneBaseline({ "a.js": 3, "b.js": 9, "new.js": 4, "zero.js": 0 }, baseline), {
    note: "n",
    files: { "a.js": 3, "b.js": 2 },
  });
});

test("영역별 합", () => {
  assert.deepEqual(
    sumByArea({ "frontend/src/pages/a/b.tsx": 2, "frontend/src/pages/c.tsx": 1, "backend/src/services/x.js": 4, "backend/src/app.js": 1 }),
    { "backend/src/app": 1, "backend/src/services": 4, "frontend/src/pages": 3 }
  );
});
