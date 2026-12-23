/**
 * 수업 출석부 화면 도우미. 상태 이름, 수업 날짜 목록, 합계를 만든다.
 */
import i18n from "i18n";
import { weekdayLabel } from "i18n/format";
import {
  TAttendance,
  TAttendanceReason,
  TAttendanceStatus,
} from "types/attendances";

/** label은 읽을 때마다 화면 언어의 사전에서 찾는다. */
export const ATTENDANCE_STATUS_OPTIONS: {
  value: TAttendanceStatus;
  label: string;
}[] = [
  { value: "present", get label() { return i18n.t("common:att.present"); } },
  { value: "late", get label() { return i18n.t("common:att.late"); } },
  { value: "early", get label() { return i18n.t("common:att.early"); } },
  { value: "absent", get label() { return i18n.t("common:att.absent"); } },
];

export const ATTENDANCE_REASON_OPTIONS: {
  value: Exclude<TAttendanceReason, "">;
  label: string;
}[] = [
  { value: "sick", get label() { return i18n.t("common:att.sick"); } },
  { value: "unexcused", get label() { return i18n.t("common:att.unexcused"); } },
  { value: "other", get label() { return i18n.t("common:att.other"); } },
];

export const attendanceStatusLabel = (status?: string) =>
  ATTENDANCE_STATUS_OPTIONS.find((option) => option.value === status)?.label ??
  "";

export const attendanceReasonLabel = (reason?: string) =>
  ATTENDANCE_REASON_OPTIONS.find((option) => option.value === reason)?.label ??
  "";

/** "2026-12-15" → "화 12/15" */
export const formatSessionLabel = (date: string) => {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) return date;
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return `${weekdayLabel(weekday)} ${month}/${day}`;
};

/** 이 기기 시각 기준 오늘 "YYYY-MM-DD" */
export const todayString = (now: Date = new Date()) => {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
    now.getDate()
  )}`;
};

/** 시간표로 만든 수업 날짜와 기록이 있는 날짜를 합쳐 오름차순으로 */
export const mergeSessionDates = (
  sessions: string[],
  records: Pick<TAttendance, "date">[]
) =>
  Array.from(
    new Set([...sessions, ...records.map((record) => record.date)])
  ).sort();

/** 처음 열 때 고를 날짜: 오늘 수업이 있으면 오늘, 없으면 지난 가장 가까운 수업, 그것도 없으면 첫 수업 */
export const pickDefaultSession = (dates: string[], today: string) => {
  if (!dates.length) return "";
  if (dates.includes(today)) return today;
  const past = dates.filter((date) => date < today);
  return past.length ? past[past.length - 1] : dates[0];
};

export type TAttendanceSummary = Record<TAttendanceStatus, number>;

export const summarizeAttendance = (
  records: Pick<TAttendance, "status">[]
): TAttendanceSummary => {
  const summary: TAttendanceSummary = {
    present: 0,
    late: 0,
    early: 0,
    absent: 0,
  };
  for (const record of records) {
    if (record.status in summary) summary[record.status] += 1;
  }
  return summary;
};
