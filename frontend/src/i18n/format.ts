/**
 * 날짜·시간을 화면 언어에 맞춰 적는다. 화면마다 "ko-KR"을 바로 쓰지 않고 여기를 거친다.
 * 한국어 화면의 결과는 전과 같다(같은 Intl 옵션을 "ko-KR"로 부른다).
 */
import i18n from "./index";
import { isSupportedLocale } from "./locale";

const INTL_LOCALE = { ko: "ko-KR", en: "en-US" } as const;

/** 지금 화면 언어에 맞는 Intl 로캘 */
export const intlLocale = (): string =>
  isSupportedLocale(i18n.language) ? INTL_LOCALE[i18n.language] : INTL_LOCALE.ko;

/** 연·월·일 시:분 (예: 2026. 12. 23. 오전 10:30) */
export const formatDateTime = (value: Date | string): string =>
  new Date(value).toLocaleString(intlLocale(), {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

/** 연·월·일 (예: 2026. 12. 23.) */
export const formatDate = (value: Date | string): string =>
  new Date(value).toLocaleDateString(intlLocale(), {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

/** 목록 칸처럼 좁은 곳에 쓰는 짧은 날짜 (예: 12. 08.) */
export const formatShortDate = (value: Date | string): string =>
  new Date(value).toLocaleDateString(intlLocale(), {
    month: "2-digit",
    day: "2-digit",
  });

/** 요일의 짧은 이름(0=일 … 6=토). 한국어는 「월」, 영어는 「Mon」. */
export const weekdayLabel = (day: number): string =>
  new Date(2023, 0, 1 + day).toLocaleDateString(intlLocale(), { weekday: "short" });

/** 연·월·일·요일 시:분 (예: 2026. 12. 23. (수) 오전 10:30) */
export const formatDateTimeWithWeekday = (value: Date | string): string =>
  new Date(value).toLocaleString(intlLocale(), {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
