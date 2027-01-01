/** 「설정」의 「출력 양식」: 켜면 문항으로 문서를 만들고 「출력 양식」 탭이 나온다. 끄면 탭과 문서가 없어진다. */
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import type { TActivityOutput, TAltFormField } from "types/altForm";
import { autoOutput } from "utils/activityOutput/autoOutput";
import style from "../altBoard.module.scss";
import SettingsHint from "../SettingsHint";

type Props = { title: string; fields: TAltFormField[]; value: TActivityOutput | undefined; onChange: (output: TActivityOutput | undefined) => void };

const OutputSetting = ({ title, fields, value, onChange }: Props) => {
  const { t } = useTranslation("forms");
  /** 저장하기 전에 다시 켜면 고치던 문서가 돌아온다 */
  const last = useRef<TActivityOutput>();
  const turn = (on: boolean) => {
    if (on) return onChange(last.current ?? { content: autoOutput(title, fields) });
    if (!window.confirm(t("output.removeConfirm"))) return;
    last.current = value;
    onChange(undefined);
  };
  return (
    <div className={style.settingsItemRow}>
      <div className={style.settingsItemText}>
        <div className={style.settingsLabelRow}>
          <span className={style.settingsLabel}>{t("output.tab")}</span>
          <SettingsHint text={t("output.settingHint")} />
        </div>
      </div>
      <div className={style.settingsToggle}>
        <ToggleSwitch ariaLabel={t("output.tab")} checked={!!value} disabled={!value && !fields.length} onChange={turn} />
        <span className={style.settingsToggleText}>{t(value ? "builder.settings.on" : "builder.settings.off")}</span>
      </div>
    </div>
  );
};

export default OutputSetting;
