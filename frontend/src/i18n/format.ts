/**
 * 날짜·시간을 화면 언어에 맞춰 적는다. 화면마다 "ko-KR"을 바로 쓰지 않고 여기를 거친다.
 * 한국어 화면의 결과는 전과 같다(같은 Intl 옵션을 "ko-KR"로 부른다).
 *
 * 값이 순간(Date·ISO 글)인 함수는 학교 시각으로 적는다: 학원이 시간대를 저장했으면 그 시간대를 Intl에 넘기고,
 * 저장하지 않았으면 넘기지 않는다(= 브라우저 시각, 전과 같다).
 * 달력 날짜(시간대가 없는 「2026-12-23」)를 적는 함수는 따로 있다(`formatLongDay`·`weekdayLabel`) — 시간대를 타지 않는다.
 */
import i18n from "./index";
import { isSupportedLocale } from "./locale";
import { displayTimeZone, schoolZoneLabel } from "./schoolTime";

export const INTL_LOCALE = { ko: "ko-KR", en: "en-US" } as const;

/** 지금 화면 언어에 맞는 Intl 로캘 */
export const intlLocale = (): string =>
  isSupportedLocale(i18n.language) ? INTL_LOCALE[i18n.language] : INTL_LOCALE.ko;

/** 순간을 적는 옵션에 학교 시간대를 더한다(저장한 학원만). */
const zoned = (options: Intl.DateTimeFormatOptions): Intl.DateTimeFormatOptions => {
  const timeZone = displayTimeZone();
  return timeZone && !options.timeZone ? { ...options, timeZone } : options;
};

/**
 * 정해진 꼴로 적는 함수를 만든다. 포매터를 만드는 값이 커서(표에 수천 줄이면 몇 초) 언어·시간대마다 한 번만 만든다.
 * options에는 적을 칸을 모두 적는다. 비우면 toLocaleString과 달리 날짜만 나온다.
 */
const fixedFormat = (options: Intl.DateTimeFormatOptions) => {
  const made = new Map<string, Intl.DateTimeFormat>();
  return (value: Date | string): string => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(date); // toLocaleString과 같은 "Invalid Date"
    const locale = intlLocale();
    // 시간대를 저장하지 않은 학원은 브라우저 시각이라, 노트북의 시간대가 바뀌면 새로 만든다
    const zone = displayTimeZone() ?? `browser${new Date().getTimezoneOffset()}`;
    const key = `${locale}|${zone}`;
    let formatter = made.get(key);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat(locale, zoned(options));
      made.set(key, formatter);
    }
    return formatter.format(date);
  };
};

/** 연·월·일 시:분 (예: 2026. 12. 23. 오전 10:30) */
export const formatDateTime = fixedFormat({
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** 월·일 시:분 (예: 12. 23. 오전 10:30) */
export const formatShortDateTime = fixedFormat({ month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });

/** 옵션을 주지 않은 날짜·시각 (예: 2026. 12. 23. 오전 10:30:00) */
export const formatFullDateTime = (value: Date | string): string =>
  new Date(value).toLocaleString(intlLocale(), zoned({}));

/** 연·월·일 (예: 2026. 12. 23.) */
export const formatDate = fixedFormat({ year: "numeric", month: "2-digit", day: "2-digit" });

/** 목록 칸처럼 좁은 곳에 쓰는 짧은 날짜 (예: 12. 08.) */
export const formatShortDate = fixedFormat({ month: "2-digit", day: "2-digit" });

/** 요일의 짧은 이름(0=일 … 6=토). 한국어는 「월」, 영어는 「Mon」. */
export const weekdayLabel = (day: number): string =>
  new Date(Date.UTC(2023, 0, 1 + day)).toLocaleDateString(intlLocale(), { weekday: "short", timeZone: "UTC" });

type LongParts = "y" | "ym" | "ymd" | "ymdw" | "mdw";
const longOptions = (parts: LongParts): Intl.DateTimeFormatOptions => ({
  year: parts === "mdw" ? undefined : "numeric",
  month: parts === "y" ? undefined : "long",
  day: parts === "y" || parts === "ym" ? undefined : "numeric",
  weekday: parts === "ymdw" || parts === "mdw" ? "long" : undefined,
});

/**
 * 순간의 긴 날짜 글. parts로 어디까지 적을지 고른다.
 * 한국어: 「2026년」「2026년 12월」「2026년 12월 23일」「2026년 12월 23일 수요일」「12월 23일 수요일」
 */
export const formatLongDate = (value: Date, parts: LongParts, locale: string = intlLocale()): string =>
  value.toLocaleDateString(locale, zoned(longOptions(parts)));

/** 달력 날짜(연·월·일 숫자)의 긴 날짜 글. 시간대와 상관없다. 글 꼴은 formatLongDate와 같다. */
export const formatLongDay = (day: { year: number; month: number; day: number }, parts: LongParts): string =>
  new Date(Date.UTC(day.year, day.month - 1, day.day)).toLocaleDateString(intlLocale(), {
    ...longOptions(parts),
    timeZone: "UTC",
  });

/** 연·월·일·요일 시:분 (예: 2026. 12. 23. (수) 오전 10:30) */
export const formatDateTimeWithWeekday = fixedFormat({
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/*
 * 화면이 쓰던 Intl 옵션을 그대로 받는 순간 글. 위의 정해진 꼴이 맞지 않는 화면(채팅의 시:분, 목록의 짧은 날짜)이 쓴다.
 * 옵션에 timeZone을 직접 준 값(UTC 날짜 열쇠)은 그대로 둔다.
 */
type Instant = Date | string | number;

/** 순간의 날짜 글(옵션 그대로, 학교 시각) */
export const formatDateWith = (value: Instant, options: Intl.DateTimeFormatOptions = {}, locale: string = intlLocale()): string =>
  new Date(value).toLocaleDateString(locale, zoned(options));

/** 순간의 시각 글(옵션 그대로, 학교 시각) */
export const formatTimeWith = (value: Instant, options: Intl.DateTimeFormatOptions = {}): string =>
  new Date(value).toLocaleTimeString(intlLocale(), zoned(options));

/** 순간의 날짜·시각 글(옵션 그대로, 학교 시각) */
export const formatDateTimeWith = (value: Instant, options: Intl.DateTimeFormatOptions = {}): string =>
  new Date(value).toLocaleString(intlLocale(), zoned(options));

/** 달력 날짜(연·월·일 숫자)의 날짜 글(옵션 그대로). 시간대와 상관없다. */
export const formatDayWith = (day: { year: number; month: number; day: number }, options: Intl.DateTimeFormatOptions): string =>
  new Date(Date.UTC(day.year, day.month - 1, day.day)).toLocaleDateString(intlLocale(), { ...options, timeZone: "UTC" });

/**
 * 마감·일정 시각 글 뒤에 학교 시간대 약어를 붙인다(「12/30 18:00 KST」).
 * 학원이 시간대를 저장했고 보는 사람의 브라우저 시각이 학교와 다를 때만 붙는다. 그 밖에는 글 그대로다.
 */
export const withSchoolZone = (text: string, instant: Date | string): string => {
  const label = schoolZoneLabel(instant);
  return label ? `${text} ${label}` : text;
};
