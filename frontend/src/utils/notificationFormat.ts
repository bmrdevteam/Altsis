import i18n from "i18n";
import { addDays, screenDayKey, screenParts, screenTextToInstant } from "i18n/schoolTime";
/** 알림·리마인더 시간 표시 (종 메뉴와 일정 패널이 함께 쓴다) */

/**
 * 알림이 생긴 때. 서버가 date를 9시간 뒤로 적던 때가 있어(#2573), 늘 맞는 createdAt을 먼저 쓴다.
 * createdAt이 없는 알림만 date로 본다.
 */
export function notificationCreatedAt(notification: {
  createdAt?: Date | string;
  date?: Date | string;
}): Date | string {
  return notification.createdAt ?? notification.date ?? new Date();
}

export function formatNotificationTime(date: Date | string): string {
  const now = new Date();
  const d = new Date(date);
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return i18n.t("common:rel.justNow");
  if (diffMin < 60) return i18n.t("common:rel.minAgo", { n: diffMin });
  if (diffHour < 24) return i18n.t("common:rel.hourAgo", { n: diffHour });
  if (diffDay < 7) return i18n.t("common:rel.dayAgo", { n: diffDay });

  return monthDay(d);
}

/** 알림이 얼마나 전에 왔는지(「3시간 전」). 생긴 때는 notificationCreatedAt이 정한다. */
export function formatNotificationAge(
  notification: Parameters<typeof notificationCreatedAt>[0]
): string {
  return formatNotificationTime(notificationCreatedAt(notification));
}

export function formatTimeUntil(date: Date | string): string {
  const now = new Date();
  const d = new Date(date);
  const diffMs = d.getTime() - now.getTime();

  if (diffMs <= 0) return i18n.t("common:rel.now");

  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMs / 3600000);

  if (diffMin < 1) return i18n.t("common:rel.within1Min");
  if (diffMin < 60) return i18n.t("common:rel.inMin", { n: diffMin });
  if (diffHour < 24) {
    const remainMin = diffMin % 60;
    if (remainMin === 0) return i18n.t("common:rel.inHour", { n: diffHour });
    return i18n.t("common:rel.inHourMin", { h: diffHour, m: remainMin });
  }

  return `${monthDay(d)} ${clockText(d)}`;
}

/**
 * 12시간제 시각. 한국어 「오전 10:30」, 영어 「10:30 AM」.
 * 오전·오후는 사전에서 찾는다: Intl의 오전·오후 글자는 실행 환경의 ICU에 따라 달라져(「AM 12:05」) 믿을 수 없다.
 */
const clockText = (d: Date): string => {
  const { hour: hours, minute } = screenParts(d);
  const half = i18n.t(hours < 12 ? "common:cal.time.am" : "common:cal.time.pm");
  const clock = `${hours % 12 || 12}:${String(minute).padStart(2, "0")}`;
  return i18n.t("common:cal.time.at", { half, clock });
};

export function formatEventTime(date: Date | string): string {
  return clockText(new Date(date));
}

/** 「12/30」 — 화면 시각의 월/일 */
export const monthDay = (date: Date | string): string => {
  const parts = screenParts(date);
  return `${parts.month}/${parts.day}`;
};

/** 리마인더가 울릴 때: 오늘은 시각만, 내일은 「내일」, 그 뒤는 월/일을 붙인다 */
export const formatReminderWhen = (raw: Date | string, now: Date = new Date()): string => {
  const day = screenDayKey(raw);
  const today = screenDayKey(now);
  const time = formatEventTime(raw);
  if (day === today) return time;
  if (day === addDays(today, 1)) return i18n.t("common:cal.rem.tomorrowAt", { time });
  return `${monthDay(raw)} ${time}`;
};

/** 리마인더 입력 칸(날짜·시각)의 순간. 화면 시각으로 읽는다. */
export const reminderInstant = (date: string, time: string): Date => screenTextToInstant(`${date}T${time}`);

/** 날짜 입력 칸에 넣을 오늘 「YYYY-MM-DD」 */
export const todayInputValue = (): string => screenDayKey(new Date());
