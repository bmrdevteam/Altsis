import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import Panel, { PanelRow, Segmented, SwitchRow, panelStyle } from "components/panel/Panel";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useDatabase from "hooks/useDatabase";
import { Locale, SUPPORTED_LOCALES } from "i18n/locale";
import { isTimeZone, timeZoneOptions } from "i18n/schoolTime";

type Props = {
  academyData: any;
  setAcademyData: React.Dispatch<any>;
};

/**
 * 학원의 언어 전환 스위치와 기본 언어, 학교 시간대 (owner).
 * 시간대는 언어 스위치와 상관없이 늘 고를 수 있다. 「지정 안 함」이면 칸을 지운다(화면은 브라우저 시각).
 * 스위치를 켠 학원에서만 설정에 「언어」가 보인다. 번역이 끝나지 않은 동안에는 시험용 학원에서만 켠다.
 * API 묶음 파일(useAPIv2)이 크기 상한에 걸려 있어 여기서 바로 부른다.
 */
const LanguageSetting = ({ academyData, setAcademyData }: Props) => {
  const { t } = useTranslation(["owner", "common"]);
  const database = useDatabase();
  const enabled = academyData?.i18nEnabled === true;
  const defaultLocale: Locale = academyData?.defaultLocale === "en" ? "en" : "ko";

  const timezone: string = isTimeZone(academyData?.timezone) ? academyData.timezone : "";
  const zones = useMemo(() => {
    const options = timeZoneOptions();
    return timezone && !options.includes(timezone) ? [timezone, ...options] : options;
  }, [timezone]);

  const update = async (data: { i18nEnabled?: boolean; defaultLocale?: Locale; timezone?: string }) => {
    try {
      const { academy } = await database.U({
        location: `academies/${academyData.academyId}/language`,
        data,
      });
      setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return (
    <Panel title={t("owner:language.title")}>
      <SwitchRow
        label={t("owner:language.switch")}
        checked={enabled}
        onChange={(i18nEnabled) => update({ i18nEnabled })}
      />
      <PanelRow label={t("owner:language.default")}>
        <Segmented
          label={t("owner:language.default")}
          value={defaultLocale}
          options={SUPPORTED_LOCALES.map((locale) => ({ value: locale, label: t(`common:language.${locale}`) }))}
          onChange={(locale) => update({ defaultLocale: locale })}
        />
      </PanelRow>
      <PanelRow label={t("owner:timezone.label")} htmlFor="academy-timezone" wide>
        <select
          id="academy-timezone"
          className={panelStyle.select}
          value={timezone}
          onChange={(event) => update({ timezone: event.target.value })}
        >
          <option value="">{t("owner:timezone.none")}</option>
          {zones.map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </select>
      </PanelRow>
    </Panel>
  );
};

export default LanguageSetting;
