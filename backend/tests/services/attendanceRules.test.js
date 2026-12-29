import {
  isInPeriod,
  canManageAttendance,
  classWeekdays,
  isDateString,
  listSessionDates,
  parseAttendanceInput,
  parseMarkAllInput,
  summarizeAttendance,
  toAttendanceView,
} from "../../src/services/attendanceRules.js";

const id = (c) => c.repeat(24);
const schoolA = id("a");
const schoolB = id("b");

describe("수업 날짜: 시간표 요일과 학기 기간으로 만든다", () => {
  test("시간표의 요일을 뽑는다. day가 없으면 label 첫 글자를 본다", () => {
    expect(classWeekdays([{ label: "월3", day: "월" }, { label: "월4", day: "월" }, { label: "금1" }])).toEqual([1, 5]);
  });

  test("요일을 알 수 없는 칸은 건너뛴다", () => {
    expect(classWeekdays([{ label: "자율" }, null])).toEqual([]);
  });

  test("기간 안의 수업 요일만 날짜로 나온다", () => {
    // 2026-03-02는 월요일
    expect(
      listSessionDates({
        time: [{ label: "월3", day: "월" }, { label: "수1", day: "수" }],
        period: { start: "2026-03-02", end: "2026-03-11" },
      })
    ).toEqual(["2026-03-02", "2026-03-04", "2026-03-09", "2026-03-11"]);
  });

  test("기간이나 요일이 없으면 빈 목록", () => {
    expect(listSessionDates({ time: [{ label: "월3", day: "월" }], period: { start: "", end: "" } })).toEqual([]);
    expect(listSessionDates({ time: [], period: { start: "2026-03-02", end: "2026-03-11" } })).toEqual([]);
  });

  test("기간이 터무니없이 길어도 끝없이 돌지 않는다", () => {
    const dates = listSessionDates({
      time: ["월", "화", "수", "목", "금", "토", "일"].map((day) => ({ label: `${day}1`, day })),
      period: { start: "2000-01-01", end: "2099-12-31" },
    });
    expect(dates.length).toBe(400);
  });

  test("달력에 없는 날짜는 날짜가 아니다", () => {
    expect(isDateString("2026-02-30")).toBe(false);
    expect(isDateString("2026-02-28")).toBe(true);
    expect(isDateString({ $gt: "" })).toBe(false);
  });
});

describe("출석 입력 권한: 담당 교사와 그 학교 관리자만", () => {
  const syllabus = { school: schoolA, teachers: [{ _id: id("1"), userId: "teacher1" }] };

  test("담당 교사는 _id나 아이디로 알아본다", () => {
    expect(canManageAttendance({ _id: id("1"), auth: "member" }, syllabus)).toBe(true);
    expect(canManageAttendance({ _id: id("9"), userId: "teacher1", auth: "member" }, syllabus)).toBe(true);
  });

  test("그 학교 관리자는 담당이 아니어도 입력한다", () => {
    const manager = { _id: id("2"), auth: "member", schools: [{ school: schoolA, schoolAuth: "manager" }] };
    expect(canManageAttendance(manager, syllabus)).toBe(true);
  });

  test("다른 학교 관리자와 학생은 입력하지 못한다", () => {
    const otherManager = { _id: id("3"), auth: "member", schools: [{ school: schoolB, schoolAuth: "manager" }] };
    const student = { _id: id("4"), userId: "student1", auth: "member", schools: [{ school: schoolA, schoolAuth: "member" }] };
    expect(canManageAttendance(otherManager, syllabus)).toBe(false);
    expect(canManageAttendance(student, syllabus)).toBe(false);
  });
});

describe("출석 한 칸 입력 확인", () => {
  const base = { syllabus: id("5"), student: id("6"), date: "2026-03-02" };

  test("지각에 사유와 메모를 붙인다", () => {
    expect(parseAttendanceInput({ ...base, status: "late", reason: "sick", memo: " 병원 " })).toEqual({
      ok: true,
      value: { ...base, status: "late", reason: "sick", memo: "병원" },
    });
  });

  test("출석에는 사유를 두지 않는다", () => {
    expect(parseAttendanceInput({ ...base, status: "present", reason: "sick" }).value.reason).toBe("");
  });

  test("status가 null이면 칸을 지우는 요청이다", () => {
    expect(parseAttendanceInput({ ...base, status: null, memo: "x" }).value).toEqual({
      ...base,
      status: null,
      reason: "",
      memo: "",
    });
  });

  test("모르는 상태·사유, 잘못된 id·날짜, 긴 메모는 받지 않는다", () => {
    expect(parseAttendanceInput({ ...base, status: "sleep" })).toMatchObject({ ok: false, status: 400 });
    expect(parseAttendanceInput({ ...base, status: "absent", reason: "travel" })).toMatchObject({ ok: false });
    expect(parseAttendanceInput({ ...base, student: { $ne: null }, status: "absent" })).toMatchObject({ ok: false });
    expect(parseAttendanceInput({ ...base, date: "2026-3-2", status: "absent" })).toMatchObject({ ok: false });
    expect(parseAttendanceInput({ ...base, status: "absent", memo: "a".repeat(201) })).toMatchObject({ ok: false });
  });

  test("상태가 빠지면 받지 않는다", () => {
    expect(parseAttendanceInput(base)).toMatchObject({ ok: false, message: "STATUS_REQUIRED" });
  });
});

describe("모두 출석 입력 확인", () => {
  test("수업과 날짜가 있어야 한다", () => {
    expect(parseMarkAllInput({ syllabus: id("5"), date: "2026-03-02" })).toEqual({
      ok: true,
      value: { syllabus: id("5"), date: "2026-03-02" },
    });
    expect(parseMarkAllInput({ syllabus: id("5") })).toMatchObject({ ok: false, message: "DATE_REQUIRED" });
  });
});

describe("합계와 응답 모양", () => {
  test("상태별로 센다", () => {
    expect(
      summarizeAttendance([{ status: "present" }, { status: "present" }, { status: "absent" }, { status: "late" }])
    ).toEqual({ present: 2, late: 1, early: 0, absent: 1 });
  });

  test("응답에는 화면이 쓰는 값만 둔다", () => {
    const view = toAttendanceView({
      _id: id("7"),
      student: id("6"),
      date: "2026-03-02",
      status: "absent",
      reason: "sick",
      memo: "병원",
      _ct: "secret",
      updatedAt: "t",
    });
    expect(view).toEqual({
      _id: id("7"),
      student: id("6"),
      date: "2026-03-02",
      status: "absent",
      reason: "sick",
      memo: "병원",
      updatedAt: "t",
    });
  });
});

describe("isInPeriod (#2556)", () => {
  test("학기 기간 안의 날짜만 받는다", () => {
    const period = { start: "2026-09-01", end: "2027-02-28" };
    expect(isInPeriod("2026-12-23", period)).toBe(true);
    expect(isInPeriod("0002-12-23", period)).toBe(false);
    expect(isInPeriod("2027-03-01", period)).toBe(false);
  });
  test("기간이 없으면 막지 않는다", () => {
    expect(isInPeriod("2026-12-23", null)).toBe(true);
  });
});
