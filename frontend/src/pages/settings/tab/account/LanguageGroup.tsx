import { forwardRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "contexts/authContext";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useDatabase from "hooks/useDatabase";
import { Locale, SUPPORTED_LOCALES, resolveLocale } from "i18n/locale";
import { AccountGroup } from "./AccountGroup";
import accountStyle from "./account.module.scss";

type Props = {
  /** 저장한 뒤, 화면 언어가 바뀌기 바로 앞에 부른다. */
  onSaved?: () => void;
};

/**
 * 내 화면 언어 고르기. 누르면 바로 저장한다.
 * 학원 스위치(i18nEnabled)가 켜진 학원에서만 보인다.
 * 저장하면 currentUser.locale이 바뀌고 I18nSync가 화면 언어를 바꾼다.
 */
const LanguageGroup = forwardRef<HTMLElement, Props>(({ onSaved }, ref) => {
  const { t } = useTranslation(["settings", "common"]);
  const { currentUser, setCurrentUser, currentSchool, schoollessAcademy } = useAuth();
  const academy = currentSchool?.academyFeatures ?? schoollessAcademy;
  const database = useDatabase();
  const [saving, setSaving] = useState<Locale | null>(null);

  if (academy?.i18nEnabled !== true) return null;

  const current = resolveLocale({
    userLocale: currentUser?.locale,
    i18nEnabled: true,
    defaultLocale: academy.defaultLocale,
  });
  const shown = saving ?? current;

  const choose = async (next: Locale) => {
    if (saving || next === current) return;
    setSaving(next);
    try {
      const { locale } = await database.U({
        location: "users/locale",
        data: { locale: next },
      });
      onSaved?.();
      setCurrentUser({ ...currentUser, locale });
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSaving(null);
    }
  };

  return (
    <AccountGroup ref={ref} title={t("settings:language.title")}>
      <div className={`${accountStyle.row} ${accountStyle.language_row}`}>
        <span className={accountStyle.name} id="language-setting-label">
          {t("settings:language.label")}
        </span>
        <div
          className={accountStyle.segmented}
          role="group"
          aria-labelledby="language-setting-label"
        >
          {SUPPORTED_LOCALES.map((locale) => (
            <button
              key={locale}
              type="button"
              lang={locale}
              className={`${accountStyle.option} ${
                shown === locale ? accountStyle.option_active : ""
              }`}
              aria-pressed={shown === locale}
              onClick={() => choose(locale)}
            >
              {t(`common:language.${locale}`)}
            </button>
          ))}
        </div>
      </div>
    </AccountGroup>
  );
});
LanguageGroup.displayName = "LanguageGroup";

export default LanguageGroup;
