import { useTranslation } from "react-i18next";
import type { TVoice } from "./useVoice";
import { voiceMegabytes } from "./voiceLib";
import { clock } from "./voiceWords";
import VoiceWave from "./VoiceWave";
import style from "./voice.module.scss";

/** 받는 만큼, 말한 시간과 소리의 크기, 안 된 까닭 */
const VoiceState = ({ voice }: { voice: TVoice }) => {
  const { t } = useTranslation("common");
  const { phase, share, seconds, error, downloading, level } = voice;
  if (error) {
    return (
      <span className={style.say} role="alert">
        {t(`voice.error.${error}` as const)}
      </span>
    );
  }
  if (phase === "loading") {
    return downloading ? (
      <>
        <span className={style.say}>{t("voice.download")}</span>
        <progress className={style.load} max={1} value={share} aria-label={t("voice.download")} />
        <span className={style.time}>{t("voice.size", { done: Math.round(share * voiceMegabytes), total: voiceMegabytes })}</span>
      </>
    ) : (
      <span className={style.say}>{t("voice.ready")}</span>
    );
  }
  if (phase === "ending") return <span className={style.say}>{t("voice.ending")}</span>;
  return (
    <>
      <span className={style.dot} data-on={phase === "live" || undefined} />
      <span className={style.time}>{clock(seconds)}</span>
      <VoiceWave level={level} on={phase === "live"} />
    </>
  );
};

export default VoiceState;
