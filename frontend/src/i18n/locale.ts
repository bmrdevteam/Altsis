/**
 * 화면 언어. 지원 언어 목록과 「누구에게 어떤 언어로 보일지」를 한곳에서 정한다.
 * 서버의 backend/src/utils/locale.js와 같은 규칙이다.
 */

export const SUPPORTED_LOCALES = ["ko", "en"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "ko";

export const isSupportedLocale = (value: unknown): value is Locale =>
  typeof value === "string" &&
  (SUPPORTED_LOCALES as readonly string[]).includes(value);

type ResolveInput = {
  /** 사용자가 고른 언어 (User.locale) */
  userLocale?: string | null;
  /** 학원 언어 전환 스위치 (Academy.i18nEnabled) */
  i18nEnabled?: boolean;
  /** 학원 기본 언어 (Academy.defaultLocale) */
  defaultLocale?: string | null;
};

/**
 * 학원 스위치가 꺼져 있으면 저장된 값과 상관없이 한국어다.
 * 켜져 있으면 사용자 설정 → 학원 기본값 → 한국어 순으로 정한다.
 */
export const resolveLocale = ({
  userLocale,
  i18nEnabled,
  defaultLocale,
}: ResolveInput = {}): Locale => {
  if (i18nEnabled !== true) return DEFAULT_LOCALE;
  if (isSupportedLocale(userLocale)) return userLocale;
  if (isSupportedLocale(defaultLocale)) return defaultLocale;
  return DEFAULT_LOCALE;
};
