/**
 * 목록 줄의 짧은 시각(채팅방 목록·Alter 대화 목록이 함께 쓴다).
 * 날은 흐른 시간이 아니라 화면 시각의 달력 날로 가른다: 같은 날이면 시각, 하루 앞 날이면 「어제」,
 * 엿새 앞까지는 「N일 전」, 그 앞은 날짜. 시간대를 저장한 학원은 학교 날, 아니면 브라우저 날이다.
 */
import { formatDateWith, formatTimeWith } from "./format";
import { screenDayKey } from "./schoolTime";

type Instant = Date | string | number;

const DAY_MS = 24 * 60 * 60 * 1000;

const dayNumber = (key: string): number => {
  const [year, month, day] = key.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / DAY_MS;
};

/** later가 earlier보다 화면 달력으로 며칠 뒤인지(같은 날 0, 자정을 한 번 넘으면 1). 읽을 수 없는 날짜면 NaN. */
export const screenDaysApart = (earlier: Instant, later: Instant): number =>
  dayNumber(screenDayKey(later)) - dayNumber(screenDayKey(earlier));

/** 「어제」·「N일 전」 낱말은 목록마다 사전이 달라 부르는 쪽이 준다. */
export type ListTimeWords = { yesterday: () => string; daysAgo: (n: number) => string };

export const formatListTime = (value: Instant | undefined, words: ListTimeWords, now: Instant = new Date()): string => {
  if (!value) return "";
  const date = new Date(value);
  const days = screenDaysApart(date, now);
  // 시계가 어긋나 앞날로 찍힌 글도 시각으로 적는다
  if (days <= 0) return formatTimeWith(date, { hour: "2-digit", minute: "2-digit" });
  if (days === 1) return words.yesterday();
  if (days < 7) return words.daysAgo(days);
  return formatDateWith(date, { month: "short", day: "numeric" });
};
