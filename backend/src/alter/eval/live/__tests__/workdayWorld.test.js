/** 하루 정리 묶음의 가상 일정(worlds/workday.js): 진짜 get_my_day가 이 자료로 문제의 답을 낼 수 있는가. */
import { dayKey, weekdayOf } from "../../../core/time.js";
import getMyDay from "../../../tools/defs/getMyDay.tool.js";
import { EVAL_CASE_SETS } from "../cases/index.js";
import { withWorldWords, worldOf } from "../worlds/index.js";
import { nextWorkday, workday } from "../worlds/workday.js";

const NOW = new Date("2026-12-28T01:00:00Z");
const read = (args, userMessage) => {
  const { deps } = workday(NOW);
  return getMyDay.handler(
    { user: { _id: "u", academyId: "a" }, academyId: "a", school: { _id: "s" }, seasonId: "", registration: { role: "teacher" }, now: NOW, userMessage, ...deps.calendar, deps },
    args
  );
};

test("기준일은 언제 재도 이틀 넘게 남은 수요일이다", () => {
  for (let n = 0; n < 10; n += 1) {
    const now = new Date(NOW.getTime() + n * 86400000);
    expect(weekdayOf(nextWorkday(now))).toBe(3);
    expect(nextWorkday(now) > dayKey(new Date(now.getTime() + 86400000))).toBe(true);
  }
});

test("문제의 날짜 자리가 모두 채워지고, 다른 문제는 그대로다", () => {
  for (const one of EVAL_CASE_SETS.daybrief2.cases) expect(withWorldWords(one).message).not.toContain("{{");
  expect(workday(NOW).words).toMatchObject({ day: "12월 30일 수요일", before: "12월 29일 화요일", exam: "1월 4일 월요일", date: "30" });
  const plain = { message: "{{day}}", id: "x" };
  expect(withWorldWords(plain)).toBe(plain);
  expect(worldOf("workday").deps.calendar.listSchoolEvents).toBeInstanceOf(Function);
});

test("그날의 겹침·빈 시간·마감·리마인더를 진짜 도구가 읽는다", async () => {
  const out = await read({ date: "2026-12-30", days: 1 }, "12월 30일 수요일 일정 정리해 줘");
  expect(out.error).toBeUndefined();
  const text = JSON.stringify(out);
  for (const part of ["과학 탐구", "09:50", "진로 협의회", "겹침", "14:30", "16:00", "탐구 보고서", "17:00", "08:20", "시약"]) expect(text).toContain(part);
  const before = JSON.stringify(await read({ date: "2026-12-29", days: 1 }, "12월 29일 화요일 일정 정리해 줘"));
  for (const part of ["방과후 계획 회의", "교무 회의", "겹침"]) expect(before).toContain(part);
});

test("그날 할 일의 차례에 그날 마감이 들고, 다음 주 일이 그 자리를 차지하지 않는다", async () => {
  const out = await read({ date: "2026-12-30", days: 1 }, "30일 할 일 우선순위 좀 정해 줘");
  expect(out.summary).toMatch(/^물은 날은 12월 30일\(수\)이고 오늘은 12월 28일\(월\)입니다/);
  expect(out.plan).toHaveLength(3);
  expect(out.plan.join("\n")).toMatch(/시약 점검[\s\S]*겹친|겹친[\s\S]*시약 점검/);
  expect(out.plan.join("\n")).toContain("「탐구 보고서」");
  expect(out.plan.join("\n")).not.toContain("1월 4일");
});
