/**
 * @file School Page Tab Item - Season AI Settings (학기 on/off만)
 */
import i18n from "i18n";
import { useEffect, useState } from "react";
import Button from "components/button/Button";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TAiSettings } from "types/seasons";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import style from "./AISettings.module.scss";

type Props = {
  _id: string;
};

const defaultAiSettings: TAiSettings = {
  enabled: false,
  permission: { teacher: false, student: false },
  guidelines: "",
  references: [],
  examples: {},
  exampleSyllabusIds: [],
};

const AISettings = (props: Props) => {
  const { SeasonAPI } = useAPIv2();
  const { currentSeason, patchCurrentSeason } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [aiSettings, setAiSettings] = useState<TAiSettings>(defaultAiSettings);

  // Alter 확인 카드로 학기 설정을 바꾸면(refresh "season") 열린 팝업의 값을 다시 읽는다(#1026).
  useEffect(() => onAlterRefresh("season", () => setIsLoading(true)), []);

  useEffect(() => {
    if (!isLoading) return;
    let cancelled = false;

    (async () => {
      try {
        const { season } = await SeasonAPI.RSeason({
          params: { _id: props._id },
        });
        if (cancelled) return;
        if (season?.aiSettings) {
          setAiSettings({
            ...defaultAiSettings,
            ...season.aiSettings,
          });
        }
      } catch (err) {
        if (!cancelled) ALERT_ERROR(err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, props._id]);

  const handleToggleEnabled = async () => {
    try {
      const next = !aiSettings.enabled;
      const { season } = await SeasonAPI.USeasonAiSettings({
        params: { _id: props._id },
        data: { enabled: next },
      });
      if (season?.aiSettings) {
        setAiSettings({
          ...defaultAiSettings,
          ...season.aiSettings,
        });
        if (String(currentSeason?._id) === String(props._id)) {
          patchCurrentSeason({
            aiSettings: {
              ...defaultAiSettings,
              ...(currentSeason?.aiSettings || {}),
              ...season.aiSettings,
            },
          });
        }
      } else {
        setAiSettings((prev) => ({ ...prev, enabled: next }));
        if (String(currentSeason?._id) === String(props._id)) {
          patchCurrentSeason({
            aiSettings: {
              ...defaultAiSettings,
              ...(currentSeason?.aiSettings || {}),
              enabled: next,
            },
          });
        }
      }
      alert(i18n.t("admin:email.saved"));
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  if (isLoading) {
    return <div className={style.loading}>{i18n.t("admin:ai.loading")}</div>;
  }

  return (
    <div className={style.root}>
      <section className={style.section}>
        <h4 className={style.sectionTitle}>{i18n.t("admin:ai.enable")}</h4>
        <p className={style.sectionHint}>
          {i18n.t("admin:seasons.ai.desc")}
        </p>
        <div className={style.statusCard}>
          <div className={style.statusMeta}>
            <span className={style.statusLabel}>{i18n.t("admin:seasons.ai.current")}</span>
            <span
              className={`${style.statusValue} ${
                aiSettings.enabled ? style.statusOn : style.statusOff
              }`}
            >
              <span className={style.statusDot} />
              {aiSettings.enabled ? i18n.t("admin:schools.feature.on") : i18n.t("admin:schools.feature.off")}
            </span>
          </div>
          <Button type="ghost" onClick={handleToggleEnabled}>
            {aiSettings.enabled ? i18n.t("admin:seasons.deactivate") : i18n.t("admin:seasons.activate")}
          </Button>
        </div>
      </section>
    </div>
  );
};

export default AISettings;
