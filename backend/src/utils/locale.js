/**
 * 화면·알림 언어. 지원 언어 목록과 「누구에게 어떤 언어로 보일지」를 한곳에서 정한다.
 * 학원 스위치(i18nEnabled)가 꺼져 있으면 저장된 값과 상관없이 한국어다 —
 * 번역이 덜 된 화면이 스위치를 켜지 않은 학원에 보이지 않게 하기 위해서다.
 */

export const SUPPORTED_LOCALES = Object.freeze(["ko", "en"]);
export const DEFAULT_LOCALE = "ko";

/** @param {unknown} value */
export const isSupportedLocale = (value) =>
  typeof value === "string" && SUPPORTED_LOCALES.includes(value);

/**
 * 사용자 설정 → 학원 기본값 → 한국어 순으로 정한다.
 * @param {{ user?: { locale?: string } | null, academy?: { i18nEnabled?: boolean, defaultLocale?: string } | null }} [input]
 * @returns {"ko"|"en"}
 */
export const resolveLocale = ({ user, academy } = {}) => {
  if (academy?.i18nEnabled !== true) return DEFAULT_LOCALE;
  if (isSupportedLocale(user?.locale)) return user.locale;
  if (isSupportedLocale(academy?.defaultLocale)) return academy.defaultLocale;
  return DEFAULT_LOCALE;
};
