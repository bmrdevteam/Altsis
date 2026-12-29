/**
 * 출석 모아보기·내려받기 도우미.
 * 기간 안 수업 날짜를 고르고, 학생마다 합계와 출석률을 내고, 엑셀·CSV에 넣을 표를 만든다.
 */
import {
  TAttendance,
  TAttendanceStatus,
  TAttendanceStudent,
} from "types/attendances";
import {
  ATTENDANCE_STATUS_OPTIONS,
  attendanceReasonLabel,
  attendanceStatusLabel,
  formatSessionLabel,
} from "./attendance";

export type TPeriod = { from: string; to: string };

/** 이번 달 1일부터 말일까지 */
export const monthPeriod = (today: string): TPeriod => {
  const [year, month] = today.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, "0");
  return { from: `${year}-${mm}-01`, to: `${year}-${mm}-${last}` };
};

/** 기간 안의 날짜만(빈 값은 끝이 없는 것으로) */
export const datesInPeriod = (dates: string[], period: TPeriod) =>
  dates.filter(
    (date) =>
      (!period.from || date >= period.from) && (!period.to || date <= period.to)
  );

export type TStudentSummary = {
  student: TAttendanceStudent;
  counts: Record<TAttendanceStatus, number>;
  /** 적은 수업 수 */
  recorded: number;
  /** 오늘까지 지난 수업 중 아직 안 적은 수 */
  missing: number;
  /** 적은 수업 중 결석이 아닌 비율(0~100). 적은 수업이 없으면 null */
  rate: number | null;
  records: TAttendance[];
};

const emptyCounts = (): Record<TAttendanceStatus, number> => ({
  present: 0,
  late: 0,
  early: 0,
  absent: 0,
});

export const attendanceRate = (recorded: number, absent: number) =>
  recorded ? Math.round(((recorded - absent) * 100) / recorded) : null;

/** 학생마다 기간 안 합계. records는 수업 하나의 기록 전체 */
export const summarizeStudents = (
  students: TAttendanceStudent[],
  records: TAttendance[],
  dates: string[],
  today: string
): TStudentSummary[] => {
  const dateSet = new Set(dates);
  const pastCount = dates.filter((date) => date <= today).length;
  return students.map((student) => {
    const mine = records
      .filter(
        (record) => record.student === student.student && dateSet.has(record.date)
      )
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const counts = emptyCounts();
    for (const record of mine) {
      if (record.status in counts) counts[record.status] += 1;
    }
    const pastRecorded = mine.filter((record) => record.date <= today).length;
    return {
      student,
      counts,
      recorded: mine.length,
      missing: Math.max(0, pastCount - pastRecorded),
      rate: attendanceRate(mine.length, counts.absent),
      records: mine,
    };
  });
};

/** 출석률 낮은 순(적은 기록이 없는 학생은 맨 뒤), 같으면 원래 순서 */
export const sortByRate = (rows: TStudentSummary[]) =>
  rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const ra = a.row.rate ?? 101;
      const rb = b.row.rate ?? 101;
      return ra - rb || a.index - b.index;
    })
    .map(({ row }) => row);

export type TClassSummary = {
  sessions: number;
  counts: Record<TAttendanceStatus, number>;
  /** 상태마다 그 상태가 한 번이라도 있는 학생 수 */
  students: Record<TAttendanceStatus, number>;
  rate: number | null;
};

export const summarizeClass = (
  rows: TStudentSummary[],
  dates: string[]
): TClassSummary => {
  const counts = emptyCounts();
  const students = emptyCounts();
  let recorded = 0;
  for (const row of rows) {
    recorded += row.recorded;
    for (const option of ATTENDANCE_STATUS_OPTIONS) {
      counts[option.value] += row.counts[option.value];
      if (row.counts[option.value]) students[option.value] += 1;
    }
  }
  return {
    sessions: dates.length,
    counts,
    students,
    rate: attendanceRate(recorded, counts.absent),
  };
};

export type TSheet = { title: string; rows: (string | number)[][] };

const studentCells = (student: TAttendanceStudent, index: number) => [
  index + 1,
  student.studentGrade ?? "",
  student.studentName ?? "",
  student.studentId ?? "",
];

/** 학생별 합계표 */
export const buildSummarySheet = (rows: TStudentSummary[]): TSheet => ({
  title: "학생별 합계",
  rows: [
    ["No", "학년", "이름", "ID", "출석", "지각", "조퇴", "결석", "미입력", "출석률(%)"],
    ...rows.map((row, index) => [
      ...studentCells(row.student, index),
      row.counts.present,
      row.counts.late,
      row.counts.early,
      row.counts.absent,
      row.missing,
      row.rate ?? "",
    ]),
  ],
});

const cellText = (record: TAttendance | undefined, withNotes: boolean) => {
  if (!record) return "";
  const status = attendanceStatusLabel(record.status);
  if (!withNotes || record.status === "present") return status;
  const extra = [attendanceReasonLabel(record.reason), record.memo]
    .filter(Boolean)
    .join(", ");
  return extra ? `${status} (${extra})` : status;
};

/** 날짜별 전체 출석부: 학생 × 수업 날짜 */
export const buildDateSheet = (
  rows: TStudentSummary[],
  dates: string[],
  withNotes: boolean
): TSheet => ({
  title: "날짜별 출석부",
  rows: [
    ["No", "학년", "이름", "ID", ...dates.map(formatSessionLabel), "출석", "지각", "조퇴", "결석", "출석률(%)"],
    ...rows.map((row, index) => {
      const byDate: Record<string, TAttendance> = {};
      for (const record of row.records) byDate[record.date] = record;
      return [
        ...studentCells(row.student, index),
        ...dates.map((date) => cellText(byDate[date], withNotes)),
        row.counts.present,
        row.counts.late,
        row.counts.early,
        row.counts.absent,
        row.rate ?? "",
      ];
    }),
  ],
});

const csvCell = (value: string | number) => {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** 엑셀에서 한글이 깨지지 않게 BOM을 붙인 CSV 글 */
export const toCsv = (sheet: TSheet) =>
  "\uFEFF" + sheet.rows.map((row) => row.map(csvCell).join(",")).join("\r\n");

/** 파일 이름에 못 쓰는 글자를 뺀다 */
export const safeFileName = (name: string) =>
  name.replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim() || "출석부";
