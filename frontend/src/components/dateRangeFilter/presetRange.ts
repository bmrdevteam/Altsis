import { addDays, nowParts, todayKey } from "i18n/schoolTime";

/** 기간 필터의 빠른 선택. 「오늘」「이번 주(월~일)」「이번 달」을 화면 시각의 달력 날짜로 낸다. */
export const presetRange = (preset: "today" | "week" | "month", now: Date = new Date()): { from: string; to: string } => {
  const today = todayKey(now);
  if (preset === "today") return { from: today, to: today };
  const { year, month, weekday } = nowParts(now);
  if (preset === "week") {
    const monday = addDays(today, -((weekday + 6) % 7)) ?? today;
    return { from: monday, to: addDays(monday, 6) ?? monday };
  }
  const first = `${today.slice(0, 8)}01`;
  const next = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
  return { from: first, to: addDays(next, -1) ?? first };
};
