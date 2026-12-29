/** 메모지의 알림 시각: 카드에 적는 글과 쓰는 칸의 값. */
import { addDays, screenClock, screenDayKey, todayKey } from "i18n/schoolTime";
import { formatReminderWhen, formatTimeUntil, reminderInstant } from "utils/notificationFormat";

/** 이만큼 남으면 「n분 후」로 적고 강조한다 */
const SOON_MS = 30 * 60 * 1000;
const FIRST_TIME = "09:00";

export type TAlarm = { date: string; time: string };

/** 카드에 적는 글. late는 곧 울리거나 이미 지난 것 */
export const alarmLabel = (at: string, now: Date = new Date()): { text: string; late: boolean } => {
  const left = new Date(at).getTime() - now.getTime();
  if (left > 0 && left <= SOON_MS) return { text: formatTimeUntil(at), late: true };
  return { text: formatReminderWhen(at, now), late: left <= 0 };
};

/** 알림을 처음 켰을 때의 값: 내일 아침 */
export const firstAlarm = (now: Date = new Date()): TAlarm => ({ date: addDays(todayKey(now), 1) ?? todayKey(now), time: FIRST_TIME });

export const alarmOf = (at: string): TAlarm => ({ date: screenDayKey(at), time: screenClock(at) });

/** 저장할 순간. 고치지 않았으면 처음 값을 그대로 보낸다: 초가 잘려 다른 시각이 되면 이미 울린 알림이 다시 울린다. */
export const alarmInstant = ({ date, time }: TAlarm, before: string | null): string => {
  if (before) {
    const was = alarmOf(before);
    if (was.date === date && was.time === time) return before;
  }
  return reminderInstant(date, time).toISOString();
};
