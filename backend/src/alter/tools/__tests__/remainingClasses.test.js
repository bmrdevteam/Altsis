import { asksRemaining, countMeetings, loadRemainingClassesLine, pickCourses, rangeEnd, rangeStart, remainingClassesLine } from "../lib/remainingClasses.js";

// 2026-12-12(토) 04:00 KST
const now = new Date("2026-12-11T19:00:00Z");
const day = (y, m, d) => Date.UTC(y, m - 1, d);
const today = day(2026, 12, 12);
const allDay = (title, from, to) => ({ title, isAllDay: true, start: new Date(from), end: new Date(to) });
const exam = allDay("2학기 기말고사", day(2026, 12, 16), day(2026, 12, 18));
const trip = allDay("체험학습", day(2026, 12, 21), day(2026, 12, 21));
const science = {
  classTitle: "2학년 과학",
  when: "화 5·6교시(2교시 연속)",
  time: [
    { label: "화5", day: "화" },
    { label: "화6", day: "화" },
    { label: "금2", day: "금" },
  ],
};
const korean = { classTitle: "2학년 국어", time: [{ label: "월1", day: "월" }] };

describe("남은 수업 횟수를 코드가 센다(2026-12-12 햇살중: 방학 날짜만 되묻고 횟수·계획 없음)", () => {
  test("남은 수업을 묻는 요청만 고른다", () => {
    expect(asksRemaining("기말고사 끝나고 방학 전까지 2학년 과학 수업 몇 번 남았어?")).toBe(true);
    expect(asksRemaining("학기 끝까지 진도 몇 차시 남았지")).toBe(true);
    expect(asksRemaining("오늘 수업 알려 줘")).toBe(false);
    expect(asksRemaining("방학 전에 가정통신문 보내야 해")).toBe(false);
  });

  test("'<행사> 끝나고'면 그 행사 다음 날부터, 아니면 내일부터", () => {
    expect(rangeStart("기말고사 끝나고 방학 전까지", [exam, trip], today)).toEqual({ t: day(2026, 12, 19), after: "2학기 기말고사" });
    expect(rangeStart("방학 전까지 몇 번 남았어", [exam], today)).toEqual({ t: day(2026, 12, 13) });
  });

  test("방학 행사가 있으면 그 전날까지, 방학식은 그날까지, 없으면 학기 끝까지", () => {
    expect(rangeEnd([allDay("겨울방학", day(2027, 1, 4), day(2027, 2, 1))], today, "2027-02-12").t).toBe(day(2027, 1, 3));
    expect(rangeEnd([allDay("방학식", day(2026, 12, 31), day(2026, 12, 31))], today, "2027-02-12").t).toBe(day(2026, 12, 31));
    const end = rangeEnd([exam], today, "2027-02-12");
    expect(end.t).toBe(day(2027, 2, 12));
    expect(end.basis).toContain("학교 일정에 방학 날짜가 없어 학기 끝 2/12(금)까지");
  });

  test("수업 요일마다 날을 세고, 행사 겹침과 공휴일을 따로 적는다", () => {
    const n = countMeetings(science, day(2026, 12, 19), day(2027, 1, 3), [exam, trip]);
    // 화 12/22·12/29, 금 12/25(성탄절 빠짐)·1/1(신정 빠짐) → 2번, 교시로 4
    expect(n.total).toBe(2);
    expect(n.periods).toBe(4);
    expect(n.holidays).toEqual(["12/25(금) 성탄절", "1/1(금) 신정"]);
    const k = countMeetings(korean, day(2026, 12, 19), day(2026, 12, 31), [exam, trip]);
    expect(k.total).toBe(2);
    expect(k.eventDays).toEqual(["12/21(월) 체험학습"]);
    expect(k.clear).toBe(1);
  });

  test("요청에 맞는 수업만, 낱말이 가장 많이 맞는 것", () => {
    expect(pickCourses([science, korean], "2학년 과학 수업 몇 번").map((c) => c.classTitle)).toEqual(["2학년 과학"]);
    expect(pickCourses([science, korean], "내 수업 몇 번 남았어").length).toBe(2);
  });

  test("한 줄에 기준·횟수·쓰는 법을 담는다", () => {
    const line = remainingClassesLine([science, korean], {
      message: "기말고사 끝나고 방학 전까지 2학년 과학 수업 몇 번 남았어?",
      today,
      events: [exam, trip],
      seasonEnd: "2027-02-12",
    });
    expect(line).toContain("12/21(월), 2학기 기말고사 뒤 첫 평일부터 학교 일정에 방학 날짜가 없어 학기 끝 2/12(금)까지");
    expect(line).toMatch(/2학년 과학\(화 5·6교시\(2교시 연속\)\) \d+번, 첫 수업 12\/22\(화\), 마지막 2\/12\(금\), 교시로는 \d+교시/);
    expect(line).not.toContain("국어");
    expect(line).toContain("횟수와 요청한 계획까지 바로 주세요");
  });

  test("학교 일정을 한 주씩 읽고 학기 끝은 ctx.season에서", async () => {
    const calls = [];
    const ctx = {
      academyId: "a1",
      school: { _id: "s1" },
      season: { period: { start: "2026-09-01", end: "2027-02-12" } },
      listSchoolEvents: async (_a, _s, start, end) => {
        calls.push([start, end]);
        return [exam, trip];
      },
    };
    const line = await loadRemainingClassesLine(ctx, [science], "기말고사 끝나고 방학 전까지 과학 몇 번 남았어?", now);
    expect(calls.length).toBeGreaterThan(5);
    expect(line).toContain("2학년 과학");
    expect(await loadRemainingClassesLine(ctx, [science], "오늘 수업 뭐야", now)).toBe("");
  });
});
