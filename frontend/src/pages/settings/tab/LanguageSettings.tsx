import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "components/button/Button";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useDatabase from "hooks/useDatabase";
import { Locale, SUPPORTED_LOCALES, resolveLocale } from "i18n/locale";
import style from "style/pages/settings/settings.module.scss";
import langStyle from "./languageSettings.module.scss";

/**
 * 내 화면 언어 고르기. 학원 스위치(i18nEnabled)가 켜진 학원에서만 메뉴에 보인다.
 * 저장하면 currentUser.locale이 바뀌고 I18nSync가 화면 언어를 바꾼다.
 */
const LanguageSettings = () => {
  const { t } = useTranslation(["settings", "common"]);
  const { currentUser, setCurrentUser, currentSchool } = useAuth();
  const database = useDatabase();

  const current = resolveLocale({
    userLocale: currentUser?.locale,
    i18nEnabled: currentSchool?.academyFeatures?.i18nEnabled,
    defaultLocale: currentSchool?.academyFeatures?.defaultLocale,
  });
  const [selected, setSelected] = useState<Locale>(current);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSelected(current);
  }, [current]);

  const save = async () => {
    setSaving(true);
    try {
      const { locale } = await database.U({
        location: "users/locale",
        data: { locale: selected },
      });
      setCurrentUser({ ...currentUser, locale });
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={style.settings_container}>
      <div className={langStyle.header}>
        <h2 className={langStyle.title}>{t("settings:language.title")}</h2>
        <Button
          type="solid"
          loading={saving}
          disabled={selected === current}
          onClick={save}
        >
          {t("common:action.save")}
        </Button>
      </div>
      <div className={langStyle.row}>
        <span className={langStyle.label} id="language-setting-label">
          {t("settings:language.label")}
        </span>
        <div
          className={langStyle.segmented}
          role="group"
          aria-labelledby="language-setting-label"
        >
          {SUPPORTED_LOCALES.map((locale) => (
            <button
              key={locale}
              type="button"
              lang={locale}
              className={`${langStyle.option} ${
                selected === locale ? langStyle.option_active : ""
              }`}
              aria-pressed={selected === locale}
              onClick={() => setSelected(locale)}
            >
              {t(`common:language.${locale}`)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default LanguageSettings;
