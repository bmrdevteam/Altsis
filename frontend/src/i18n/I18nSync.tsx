import { useEffect } from "react";
import { useAuthMaybe } from "contexts/authContext";
import i18n from "./index";
import { resolveLocale } from "./locale";

/**
 * 로그인한 사용자와 학원 설정에 맞춰 화면 언어와 <html lang>을 맞춘다.
 * 로그인 전이거나 학원 스위치가 꺼져 있으면 한국어다.
 */
const I18nSync = () => {
  const auth = useAuthMaybe();
  const locale = resolveLocale({
    userLocale: auth?.currentUser?.locale,
    i18nEnabled: auth?.currentSchool?.academyFeatures?.i18nEnabled,
    defaultLocale: auth?.currentSchool?.academyFeatures?.defaultLocale,
  });

  useEffect(() => {
    if (i18n.language !== locale) void i18n.changeLanguage(locale);
    document.documentElement.lang = locale;
  }, [locale]);

  return null;
};

export default I18nSync;
