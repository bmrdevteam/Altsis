/** 일정 상세에 적는 반복 한 줄. 예: 「매주 월, 수 · 2027. 02. 26.까지」 */
import i18n from "i18n";
import { formatDayWith, weekdayLabel } from "i18n/format";
import { EventItem } from "./calendarData";

type Repeating = Pick<EventItem, "recurrenceType" | "recurrenceDays" | "recurrenceEndDate">;

/** @returns 반복하지 않으면 빈 글자 */
export const repeatText = ({ recurrenceType, recurrenceDays = [], recurrenceEndDate }: Repeating): string => {
  if (!recurrenceType || recurrenceType === "none") return "";
  const days = recurrenceType === "weekly" ? recurrenceDays.map(weekdayLabel).join(", ") : "";
  const repeat = [i18n.t(`common:cal.form.${recurrenceType}`), days].filter(Boolean).join(" ");
  if (!recurrenceEndDate) return repeat;
  const [year, month, day] = recurrenceEndDate.split("-").map(Number);
  const date = formatDayWith({ year, month, day }, { year: "numeric", month: "numeric", day: "numeric" });
  return i18n.t("common:cal.pop.repeatUntil", { repeat, date });
};
