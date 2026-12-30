import { SEASON_COURSE_LISTS } from "../seasonCourseLists.js";
import { timetableSlots } from "../../../tools/lib/timetableSlots.js";
import { validate } from "../../../../utils/validate.js";
import {
  DAY_WORLD,
  missingOf,
  nextMondayFrom,
  resolveDay,
} from "../dayWorld.js";
import {
  buildDaySeedPlan,
  kstAt,
  pastAt,
  summarizePlan,
  thisMondayFrom,
} from "../daySeedPlan.js";

// 2026-12-14는 월요일. 시드는 그 주 월요일 아침 7시(KST)에 돌린 것으로 한다.
const BASE = "2026-12-14";
const NOW = new Date("2026-12-14T07:00:00+09:00").getTime();
const plan = buildDaySeedPlan({ baseMonday: BASE, now: NOW });

describe("시험용 학교의 사람", () => {
  test("교사 여러 명과 학생 수십 명이 들어간다", () => {
    const teachers = plan.users.filter((u) => u.role === "teacher");
    const students = plan.users.filter((u) => u.role === "student");
    expect(teachers.length).toBeGreaterThanOrEqual(4);
    expect(students.length).toBeGreaterThanOrEqual(30);
  });

  test("아이디·이름·전화번호가 Altsis 검사를 통과한다", () => {
    for (const u of plan.users) {
      expect([u.userId, validate("userId", u.userId)]).toEqual([
        u.userId,
        true,
      ]);
      expect([u.userName, validate("userName", u.userName)]).toEqual([
        u.userName,
        true,
      ]);
      expect([u.tel, validate("tel", u.tel)]).toEqual([u.tel, true]);
    }
    expect(validate("academyId", plan.academy.academyId)).toBe(true);
    expect(validate("academyName", plan.academy.academyName)).toBe(true);
    expect(validate("adminId", plan.academy.adminId)).toBe(true);
    expect(validate("adminName", plan.academy.adminName)).toBe(true);
    expect(validate("schoolId", plan.school.schoolId)).toBe(true);
    expect(validate("schoolName", plan.school.schoolName)).toBe(true);
  });

  test("아이디와 이름이 겹치지 않는다", () => {
    const ids = plan.users.map((u) => u.userId);
    const names = plan.users.map((u) => u.userName);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(names).size).toBe(names.length);
  });

  test("학생마다 학년·반과 담임이 있다", () => {
    for (const s of plan.users.filter((u) => u.role === "student")) {
      expect(s.grade).toMatch(/^\d학년$/);
      expect(s.group).toMatch(/^\d반$/);
      expect(plan.users.find((u) => u.key === s.homeroomKey)?.role).toBe(
        "teacher",
      );
    }
  });
});

describe("수업과 평가", () => {
  const sci2 = plan.courses.find((c) => c.key === "sci2");

  test("시간표가 요일·교시 칸으로 풀린다", () => {
    expect(sci2.time).toEqual([
      { label: "월3", day: "월", start: "10:50", end: "11:35" },
      { label: "수2", day: "수", start: "09:55", end: "10:40" },
      { label: "금4", day: "금", start: "11:45", end: "12:30" },
    ]);
  });

  test("평가가 빈 학생은 세계의 gaps와 같다", () => {
    const empty = Object.entries(sci2.evaluations)
      .filter(([, ev]) => Object.keys(ev).length === 0)
      .map(([k]) => k);
    expect(empty).toEqual(["s3", "s6", "s8"]);
  });

  test("수업의 수강생은 모두 계정이 있다", () => {
    const keys = new Set(plan.users.map((u) => u.key));
    for (const c of plan.courses)
      for (const s of c.students) expect(keys.has(s)).toBe(true);
  });
});

describe("보드·제출·결재", () => {
  const forms = plan.boards.flatMap((b) => b.forms);

  test("생태계 보고서 제출 현황은 세계의 미제출 학생과 맞는다", () => {
    const eco = forms.find((f) => f.key === "eco-report");
    const board = plan.boards.find((b) => b.forms.includes(eco));
    const notIn = board.respondentKeys.filter(
      (k) => !eco.rows.some((r) => r.respondentKey === k),
    );
    const names = notIn.map(
      (k) => plan.users.find((u) => u.key === k).userName,
    );
    expect(names).toEqual(missingOf("eco-report"));
  });

  test("마감은 한국 시간으로 기준 월요일에서 며칠 뒤다", () => {
    const eco = forms.find((f) => f.key === "eco-report");
    expect(eco.settings.closeAt.toISOString()).toBe("2026-12-16T14:59:00.000Z"); // 12-16 23:59 KST
  });

  test("이미 일어난 제출은 시드 시각보다 앞선다", () => {
    for (const f of forms)
      for (const r of f.rows) expect(r.submittedAt.getTime()).toBeLessThan(NOW);
  });

  test("결재 대기는 세계의 결재 셋이고, 결재자 키가 담겨 있다", () => {
    const rows = forms.flatMap((f) => f.rows).filter((r) => r.approvalKey);
    expect(rows.map((r) => r.approvalKey).sort()).toEqual([
      "supply-lee",
      "trip-s2",
      "trip-s5",
    ]);
    const trip = forms.find((f) => f.key === "trip-2-1");
    expect(
      trip.fields.find((x) => x.type === "approval").approvalLine.steps[0]
        .approverKey,
    ).toBe("kim");
  });

  test("체험학습 날짜가 실제 날짜로 풀리고, 하나는 기말고사와 겹친다", () => {
    const trip = forms.find((f) => f.key === "trip-2-1");
    const s5 = trip.rows.find((r) => r.approvalKey === "trip-s5");
    const exam = plan.calendar.find((e) => e.title === "2학기 기말고사");
    const day = new Date(`${s5.data.날짜}T12:00:00+09:00`).getTime();
    expect(day).toBeGreaterThan(exam.start.getTime());
    expect(day).toBeLessThan(exam.end.getTime());
    expect(s5.data.날짜).toBe(resolveDay(BASE, 10).iso);
  });
});

describe("일정·규정·메시지", () => {
  test("메시지는 시드 시각보다 앞서고 보낸 차례를 지킨다", () => {
    const [first, second] = plan.messages;
    expect(first.sentAt.getTime()).toBeLessThan(NOW);
    expect(second.sentAt.getTime()).toBeLessThan(NOW);
    expect(first.sentAt.getTime()).toBeLessThan(second.sentAt.getTime());
  });

  test("월요일 오후에 시드하면 메시지 시각을 그대로 쓴다", () => {
    const later = buildDaySeedPlan({
      baseMonday: BASE,
      now: new Date("2026-12-14T15:00:00+09:00").getTime(),
    });
    expect(later.messages[0].sentAt.toISOString()).toBe(
      kstAt(BASE, 0, "07:52").toISOString(),
    );
  });

  test("체험학습 규정이 라이브러리에 들어간다", () => {
    expect(plan.library.map((r) => r.content).join(" ")).toContain(
      "정기고사 기간",
    );
  });

  test("요약에는 비밀번호가 없다", () => {
    const text = JSON.stringify(summarizePlan(plan));
    expect(text).not.toMatch(/password|비밀번호/i);
    expect(summarizePlan(plan).pendingApprovals).toBe(3);
  });
});

describe("날짜 도우미", () => {
  test("이번 주 월요일과 다음 월요일", () => {
    const wed = new Date("2026-12-16T10:00:00+09:00").getTime();
    expect(thisMondayFrom(wed)).toBe("2026-12-14");
    expect(nextMondayFrom(wed)).toBe("2026-12-21");
    expect(thisMondayFrom(NOW)).toBe("2026-12-14");
  });

  test("한국 시간 자정 직후도 그 날로 본다", () => {
    // 2026-12-14 00:30 KST = 2026-12-13 15:30 UTC(일요일)
    expect(thisMondayFrom(new Date("2026-12-13T15:30:00Z").getTime())).toBe(
      "2026-12-14",
    );
  });

  test("pastAt은 지난 시각은 그대로, 오지 않은 시각은 당긴다", () => {
    const past = new Date(NOW - 3600 * 1000);
    expect(pastAt(past, NOW, 5)).toBe(past);
    expect(pastAt(new Date(NOW + 1000), NOW, 5).getTime()).toBe(
      NOW - 5 * 60 * 1000,
    );
  });

  test("월요일이 아닌 기준일은 받지 않는다", () => {
    expect(() =>
      buildDaySeedPlan({ baseMonday: "2026-12-15", now: NOW }),
    ).toThrow("월요일");
    expect(() => buildDaySeedPlan({ baseMonday: "12/14", now: NOW })).toThrow();
  });

  test("세계의 학원 id는 시드 계획과 같다", () => {
    expect(plan.academy.academyId).toBe(DAY_WORLD.academyId);
  });
});

test("학기 목록으로 수업을 개설할 수 있다: 교과목, 강의실, 고를 수 있는 교시", () => {
  expect(SEASON_COURSE_LISTS.subjects.data.length).toBeGreaterThan(2);
  expect(SEASON_COURSE_LISTS.classrooms).toContain("과학실");
  const slots = timetableSlots(SEASON_COURSE_LISTS.formTimetable.data);
  expect(slots).toHaveLength(35);
  expect(slots[0]).toMatchObject({ label: "월1", day: "월", start: "09:00", end: "09:45" });
});
