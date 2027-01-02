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

/** 학원의 언어 설정 두 칸 (Academy.i18nEnabled, Academy.defaultLocale) */
export type AcademyLocaleSetting = {
  i18nEnabled?: boolean;
  defaultLocale?: string | null;
};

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

type ScreenInput = {
  /** 로그인한 사용자. 없으면 로그인 전이다. */
  user?: { locale?: string | null } | null;
  /** 로그인한 사용자의 학원 설정 */
  academy?: AcademyLocaleSetting | null;
  /** 로그인 전에 고른 학원(로그인 화면의 학원). 아직 고르지 않았으면 없다. */
  guestAcademy?: AcademyLocaleSetting | null;
  /** 로그인하지 않은 사람이 소개 페이지에서 고른 언어(visitorLocale.ts) */
  visitorLocale?: Locale | null;
};

/**
 * 지금 화면의 언어. 로그인했으면 위 규칙(사용자 설정 우선)이고,
 * 로그인 전이면 고른 학원의 기본 언어다(스위치가 꺼졌으면 한국어). 학원을 고르기 전이면 소개 페이지에서 고른 언어, 그것도 없으면 한국어다.
 */
export const resolveScreenLocale = ({ user, academy, guestAcademy, visitorLocale }: ScreenInput = {}): Locale =>
  user
    ? resolveLocale({ userLocale: user.locale, i18nEnabled: academy?.i18nEnabled, defaultLocale: academy?.defaultLocale })
    : guestAcademy
      ? resolveLocale({ i18nEnabled: guestAcademy.i18nEnabled, defaultLocale: guestAcademy.defaultLocale })
      : (visitorLocale ?? DEFAULT_LOCALE);
