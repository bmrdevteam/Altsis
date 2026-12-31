/**
 * 기록의 응답 한 줄에 붙이는 말: 「요일마다」 활동의 몇 회차인지(#2632), 값이 없는 「행 추가」 줄인지(#2615).
 */
import i18n from "i18n";
import type { TAltForm } from "types/altForm";
import type { TAltSheetRow } from "types/altSheet";
import { isWeekdayScheduleEnabled, listOccurrences, parseOccurrenceKey, rowMatchesOccurrence } from "./weekdaySchedule";

/** 회차 열·필터의 열쇠 */
export const OCCURRENCE_KEY = "_occurrence";

type TOccurrenceLabelOf = (row: TAltSheetRow) => string;

const monthDay = (key: string) => {
  const day = parseOccurrenceKey(key);
  return day ? `${day.month}/${day.day}` : "";
};

/**
 * 응답마다 「2회차 · 12/8」을 만드는 함수. 요일마다 여는 활동이 아니면 null(회차 열을 두지 않는다).
 * 기간을 바꿔 지금은 없는 회차에 낸 응답은 그 날짜만, 어느 회차인지 모르는 응답은 「-」로 보인다.
 */
export const occurrenceLabelOf = (form: TAltForm | undefined): TOccurrenceLabelOf | null => {
  if (!form || !isWeekdayScheduleEnabled(form)) return null;
  const all = listOccurrences(form);
  return (row) => {
    const found = all.find((one) => rowMatchesOccurrence(row, one, all));
    if (found) return i18n.t("forms:occurrence.short", { n: found.index, date: monthDay(found.key) });
    return monthDay(row._weekdayOccurrenceKey || "") || "-";
  };
};

/** 회차 필터: 「2」·「2회차」는 앞에서부터, 「12/8」은 날짜와 견준다(「1회차」에 11회차가 걸리지 않게). */
export const matchesOccurrence = (label: string, query: string): boolean => {
  const q = query.trim().toLowerCase();
  const text = label.toLowerCase();
  return !q || text.startsWith(q) || text.includes(` ${q}`);
};

/** 「행 추가」로 만들고 아직 아무 값도 넣지 않은 줄. 서버는 값이 들어올 때 제출 시각을 적는다. */
export const isBlankAddedRow = (row: Pick<TAltSheetRow, "data"> & { _submittedAt?: string | null }): boolean =>
  row._submittedAt === null &&
  !Object.entries(row.data || {}).some(([key, v]) => !key.startsWith("_") && v !== null && v !== undefined && v !== "");
