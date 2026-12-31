import { useTranslation } from "react-i18next";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import { TAiUse } from "types/altForm";
import SettingsHint from "./SettingsHint";
import { AI_USE_LEVELS, AI_USE_PLACES, pickAiUse, toggleAiPlace } from "./formAiUse";
import boardStyle from "./altBoard.module.scss";
import style from "./aiUse.module.scss";

type Props = {
  value?: TAiUse | null;
  onChange: (next: TAiUse | null) => void;
  /** 「AI를 쓴 곳과 방법」 문항이 있는지 */
  report: boolean;
  onReport: (on: boolean) => void;
};

/** 활동 설정의 「AI 사용」: 허용·일부·불허와, 일부일 때의 범위 */
const AiUseSettings = ({ value, onChange, report, onReport }: Props) => {
  const { t } = useTranslation("forms");
  const pick = (level: TAiUse["level"]) => {
    const next = pickAiUse(value, level);
    const open = next && next.level !== "none";
    const wasOpen = value && value.level !== "none";
    onChange(next);
    if (Boolean(open) !== Boolean(wasOpen)) onReport(Boolean(open)); // 쓰게 하면 쓴 곳을 적는 문항도 함께 둔다
  };
  return (
    <>
      <div className={boardStyle.settingsItemRow}>
        <div className={boardStyle.settingsLabelRow}>
          <span className={boardStyle.settingsLabel}>{t("aiUse.title")}</span>
          <SettingsHint text={t("aiUse.hint")} />
        </div>
        <div className={style.levels} role="group" aria-label={t("aiUse.title")}>
          {AI_USE_LEVELS.map((level) => (
            <button key={level} type="button" className={style.pick} aria-pressed={value?.level === level} onClick={() => pick(level)}>
              {t(`aiUse.level.${level}`)}
            </button>
          ))}
        </div>
      </div>
      {value?.level === "part" && (
        <div className={style.stack}>
          <span>{t("aiUse.can")}</span>
          <div className={style.places} role="group" aria-label={t("aiUse.can")}>
            {AI_USE_PLACES.map((place) => (
              <button key={place} type="button" className={style.pick} aria-pressed={!!value.can?.includes(place)} onClick={() => onChange(toggleAiPlace(value, place))}>
                {t(`aiUse.place.${place}`)}
              </button>
            ))}
          </div>
          <label>
            {t("aiUse.own")}
            <input type="text" maxLength={200} value={value.own ?? ""} onChange={(e) => onChange({ ...value, own: e.target.value })} />
          </label>
        </div>
      )}
      {value && value.level !== "none" && (
        <div className={boardStyle.settingsItemRow}>
          <span className={boardStyle.settingsLabel}>{t("aiUse.report")}</span>
          <ToggleSwitch checked={report} onChange={onReport} ariaLabel={t("aiUse.report")} />
        </div>
      )}
    </>
  );
};

export default AiUseSettings;
