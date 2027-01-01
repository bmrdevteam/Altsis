/** 일정 상세에 적는 알림 한 줄. 예: 「일정 시작 알림, 리마인더 15분 전」 */
import i18n from "i18n";
import { EventItem } from "./calendarData";

type Alerting = Pick<EventItem, "reminder" | "scheduleStart">;

/** 일정 추가 창의 고르기와 같은 말로 적는 시각들 */
const PRESET_MINUTES = [15, 30, 60, 1440] as const;

const reminderText = ({ minutesBefore, useDefault }: NonNullable<Alerting["reminder"]>): string => {
  const name = i18n.t("common:cal.form.reminder");
  if (useDefault || !minutesBefore) return name;
  const preset = PRESET_MINUTES.find((minutes) => minutes === minutesBefore);
  const before = preset ? i18n.t(`common:cal.form.before${preset}`) : i18n.t("common:cal.pop.minutesBefore", { n: minutesBefore });
  return `${name} ${before}`;
};

/** @returns 켜 둔 알림이 없으면 빈 글자 */
export const alertText = ({ reminder, scheduleStart }: Alerting): string =>
  [scheduleStart?.enabled && i18n.t("common:cal.form.startAlert"), reminder?.enabled && reminderText(reminder)]
    .filter(Boolean)
    .join(", ");
