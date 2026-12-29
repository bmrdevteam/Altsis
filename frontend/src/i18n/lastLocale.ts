/**
 * 이 브라우저가 마지막으로 보인 언어. 사용자를 읽기 전의 첫 화면(public/index.html의 글과 로딩 화면)만 이 값을 쓴다.
 * 화면 언어를 정하는 것은 그대로 locale.ts의 resolveScreenLocale이고, 정해지면 I18nSync가 여기에 남긴다.
 */
import { DEFAULT_LOCALE, isSupportedLocale, type Locale } from "./locale";

/** public/index.html도 이 열쇠를 읽는다 */
export const LAST_LOCALE_KEY = "AppLocale";

export const readLastLocale = (): Locale => {
  try {
    const saved = window.localStorage.getItem(LAST_LOCALE_KEY);
    return isSupportedLocale(saved) ? saved : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
};

export const saveLastLocale = (locale: string) => {
  try {
    window.localStorage.setItem(LAST_LOCALE_KEY, locale);
  } catch {
    // 저장소를 못 쓰는 브라우저는 첫 화면만 한국어로 보인다
  }
};
