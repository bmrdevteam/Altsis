import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import Button from "components/button/Button";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useDatabase from "hooks/useDatabase";
import { Locale, SUPPORTED_LOCALES } from "i18n/locale";
import { isTimeZone, timeZoneOptions } from "i18n/schoolTime";

type Props = {
  academyData: any;
  setAcademyData: React.Dispatch<any>;
};

const rowStyle: React.CSSProperties = {
  padding: "16px",
  border: "1px solid var(--border-color)",
  borderRadius: "8px",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "12px",
  marginBottom: "12px",
};
const buttonStyle: React.CSSProperties = { borderRadius: "4px", height: "32px" };
const selectStyle: React.CSSProperties = {
  ...buttonStyle,
  maxWidth: "260px",
  padding: "0 8px",
  border: "1px solid var(--border-color)",
  background: "var(--background-color)",
  color: "var(--text-color)",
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
    <div style={{ marginTop: "32px" }}>
      <h3 style={{ marginBottom: "12px" }}>{t("owner:language.title")}</h3>
      <div style={rowStyle}>
        <div style={{ fontWeight: 500 }}>{t("owner:language.switch")}</div>
        <Button
          type="ghost"
          style={buttonStyle}
          onClick={() => update({ i18nEnabled: !enabled })}
        >
          {enabled ? t("common:action.turnOff") : t("common:action.turnOn")}
        </Button>
      </div>
      <div style={rowStyle}>
        <div style={{ fontWeight: 500 }}>{t("owner:language.default")}</div>
        <div style={{ display: "flex", gap: "8px" }}>
          {SUPPORTED_LOCALES.map((locale) => (
            <Button
              key={locale}
              type={defaultLocale === locale ? "solid" : "ghost"}
              style={buttonStyle}
              disabled={defaultLocale === locale}
              onClick={() => update({ defaultLocale: locale })}
            >
              {t(`common:language.${locale}`)}
            </Button>
          ))}
        </div>
      </div>
      <div style={rowStyle}>
        <label htmlFor="academy-timezone" style={{ fontWeight: 500 }}>
          {t("owner:timezone.label")}
        </label>
        <select
          id="academy-timezone"
          style={selectStyle}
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
      </div>
    </div>
  );
};

export default LanguageSetting;
