import i18n from "i18n";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "i18n/locale";
import { setVisitorLocale } from "i18n/visitorLocale";
import style from "./altsis.module.scss";

/** 소개 페이지를 다른 언어로 본다. 로그인한 사람에게는 두지 않는다(설정에서 고른 언어를 따른다) */
const LocaleSwitch = () => {
  const other = SUPPORTED_LOCALES.find((locale) => locale !== i18n.language) ?? DEFAULT_LOCALE;
  return (
    <button type="button" className={style.locale} lang={other} onClick={() => setVisitorLocale(other)}>
      {i18n.t("pages:altsis.otherLanguage")}
    </button>
  );
};

export default LocaleSwitch;
