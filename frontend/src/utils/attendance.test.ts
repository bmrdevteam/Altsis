import {
  attendanceReasonLabel,
  attendanceStatusLabel,
  formatSessionLabel,
  mergeSessionDates,
  pickDefaultSession,
  summarizeAttendance,
  todayString,
} from "./attendance";

describe("출석부 화면 도우미", () => {
  test("날짜를 요일과 월/일로 보인다", () => {
    expect(formatSessionLabel("2026-12-15")).toBe("화 12/15");
    expect(formatSessionLabel("2026-03-02")).toBe("월 3/2");
  });

  test("오늘을 YYYY-MM-DD로", () => {
    expect(todayString(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  test("수업 날짜와 기록 날짜를 합쳐 정렬한다", () => {
    expect(
      mergeSessionDates(["2026-03-04", "2026-03-02"], [
        { date: "2026-03-03" },
        { date: "2026-03-02" },
      ])
    ).toEqual(["2026-03-02", "2026-03-03", "2026-03-04"]);
  });

  test("처음 고를 날짜는 오늘, 지난 가장 가까운 수업, 첫 수업 순", () => {
    const dates = ["2026-03-02", "2026-03-04", "2026-03-09"];
    expect(pickDefaultSession(dates, "2026-03-04")).toBe("2026-03-04");
    expect(pickDefaultSession(dates, "2026-03-06")).toBe("2026-03-04");
    expect(pickDefaultSession(dates, "2026-02-01")).toBe("2026-03-02");
    expect(pickDefaultSession([], "2026-02-01")).toBe("");
  });

  test("상태별로 센다", () => {
    expect(
      summarizeAttendance([
        { status: "present" },
        { status: "absent" },
        { status: "present" },
      ])
    ).toEqual({ present: 2, late: 0, early: 0, absent: 1 });
  });

  test("상태·사유 이름", () => {
    expect(attendanceStatusLabel("early")).toBe("조퇴");
    expect(attendanceReasonLabel("unexcused")).toBe("미인정");
    expect(attendanceStatusLabel("x")).toBe("");
  });
});
