import { useEffect } from "react";
import { useAuthMaybe } from "contexts/authContext";
import i18n from "./index";
import { useGuestAcademy } from "./guestAcademy";
import { resolveScreenLocale } from "./locale";

/**
 * 로그인한 사용자와 학원 설정에 맞춰 화면 언어와 <html lang>을 맞춘다.
 * 로그인 전에는 고른 학원의 기본 언어를 따른다. 학원 스위치가 꺼져 있으면 한국어다.
 */
const I18nSync = () => {
  const auth = useAuthMaybe();
  const guestAcademy = useGuestAcademy();
  const locale = resolveScreenLocale({
    user: auth?.currentUser,
    academy: auth?.currentSchool?.academyFeatures,
    guestAcademy,
  });

  useEffect(() => {
    if (i18n.language !== locale) void i18n.changeLanguage(locale);
    document.documentElement.lang = locale;
  }, [locale]);

  return null;
};

export default I18nSync;
