import { TAttendance } from "types/attendances";
import {
  buildDateSheet,
  buildSummarySheet,
  datesInPeriod,
  monthPeriod,
  safeFileName,
  sortByRate,
  summarizeClass,
  summarizeStudents,
  toCsv,
} from "./attendanceReport";

const rec = (
  student: string,
  date: string,
  status: TAttendance["status"],
  reason: TAttendance["reason"] = "",
  memo = ""
): TAttendance => ({ _id: `${student}${date}`, student, date, status, reason, memo });

const students = [
  { student: "a", studentName: "가", studentId: "a1", studentGrade: "1" },
  { student: "b", studentName: "나", studentId: "b1", studentGrade: "1" },
  { student: "c", studentName: "다", studentId: "c1", studentGrade: "1" },
];
const dates = ["2027-01-07", "2027-01-14", "2027-01-21"];
const records = [
  rec("a", "2027-01-07", "present"),
  rec("a", "2027-01-14", "absent", "sick", "열"),
  rec("a", "2027-01-21", "late"),
  rec("b", "2027-01-07", "present"),
  rec("b", "2027-01-14", "present"),
  rec("b", "2026-12-31", "absent"),
];

describe("출석 모아보기", () => {
  test("이번 달 기간", () => {
    expect(monthPeriod("2027-02-11")).toEqual({ from: "2027-02-01", to: "2027-02-28" });
    expect(monthPeriod("2028-02-03").to).toBe("2028-02-29");
  });

  test("기간 안 날짜만 고른다", () => {
    expect(datesInPeriod(dates, { from: "2027-01-10", to: "" })).toEqual([
      "2027-01-14",
      "2027-01-21",
    ]);
    expect(datesInPeriod(dates, { from: "", to: "" })).toEqual(dates);
  });

  test("학생마다 합계와 출석률, 기간 밖 기록은 뺀다", () => {
    const rows = summarizeStudents(students, records, dates, "2027-01-21");
    expect(rows[0].counts).toEqual({ present: 1, late: 1, early: 0, absent: 1 });
    expect(rows[0].rate).toBe(67);
    expect(rows[1].counts.absent).toBe(0);
    expect(rows[1].rate).toBe(100);
    expect(rows[1].missing).toBe(1);
    expect(rows[2].rate).toBeNull();
    expect(rows[2].missing).toBe(3);
  });

  test("아직 오지 않은 수업은 미입력으로 세지 않는다", () => {
    const rows = summarizeStudents(students, records, dates, "2027-01-10");
    expect(rows[2].missing).toBe(1);
  });

  test("출석률 낮은 순, 기록 없는 학생은 맨 뒤", () => {
    const rows = sortByRate(summarizeStudents(students, records, dates, "2027-01-21"));
    expect(rows.map((row) => row.student.student)).toEqual(["a", "b", "c"]);
  });

  test("반 전체 합계", () => {
    const rows = summarizeStudents(students, records, dates, "2027-01-21");
    const total = summarizeClass(rows, dates);
    expect(total.sessions).toBe(3);
    expect(total.counts).toEqual({ present: 3, late: 1, early: 0, absent: 1 });
    expect(total.students.absent).toBe(1);
    expect(total.rate).toBe(80);
  });

  test("학생별 합계표와 날짜별 표", () => {
    const rows = summarizeStudents(students, records, dates, "2027-01-21");
    const summary = buildSummarySheet(rows);
    expect(summary.rows[0][0]).toBe("No");
    expect(summary.rows[1]).toEqual([1, "1", "가", "a1", 1, 1, 0, 1, 0, 67]);
    expect(summary.rows[3][9]).toBe("");

    const withNotes = buildDateSheet(rows, dates, true);
    expect(withNotes.rows[0][4]).toBe("목 1/7");
    expect(withNotes.rows[1].slice(4, 7)).toEqual(["출석", "결석 (질병, 열)", "지각"]);
    const plain = buildDateSheet(rows, dates, false);
    expect(plain.rows[1][5]).toBe("결석");
    expect(plain.rows[2][6]).toBe("");
  });

  test("CSV는 BOM과 따옴표 처리", () => {
    const csv = toCsv({ title: "t", rows: [["a", 'b"c'], ["d,e", 1]] });
    expect(csv).toBe('\uFEFFa,"b""c"\r\n"d,e",1');
  });

  test("파일 이름에 못 쓰는 글자를 뺀다", () => {
    expect(safeFileName("1학년/과학: 출석")).toBe("1학년 과학 출석");
    expect(safeFileName("  ")).toBe("출석부");
  });
});
