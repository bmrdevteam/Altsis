import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import i18n from "i18n";
import VoiceIcon from "components/voice/VoiceIcon";
import { clock } from "components/voice/voiceWords";
import type { TRecording } from "./useRecording";
import style from "./record.module.scss";

type Props = {
  recording: TRecording;
  /** 놓인 곳: 청중이 보는 화면, 발표자 화면 */
  place: "show" | "desk";
};

/** 「녹화」 단추와 펼친 창, 녹화하는 동안의 시간과 단추 */
const RecordTools = ({ recording, place }: Props) => {
  const { t } = useTranslation("editor");
  const { phase, mic, camera, error, seconds } = recording;
  if (!recording.can) return null;

  const icon = (name: string) => <Svg type={name} width="18px" height="18px" />;
  const choice = (name: "mic" | "face", on: boolean, onClick: () => void) => (
    <button type="button" className={style.choice} role="switch" aria-checked={on} onClick={onClick}>
      {name === "mic" ? <VoiceIcon name="mic" /> : icon("user")}
      <span>{t(`slides.record.${name}`)}</span>
      <i />
    </button>
  );
  const tool = (name: "hold" | "resume" | "finish", picture: string, onClick: () => void): ReactNode => (
    <button type="button" aria-label={t(`slides.record.${name}`)} onClick={onClick}>
      {icon(picture)}
      <span>{t(`slides.record.${name}`)}</span>
    </button>
  );

  if (recording.busy) {
    const held = phase === "held";
    return (
      <div className={style.live} data-place={place} data-held={held || undefined} role="group" aria-label={t("slides.record.name")}>
        <i />
        <time>{clock(seconds)}</time>
        {held ? tool("resume", "play", recording.resume) : tool("hold", "pause", recording.hold)}
        {tool("finish", "stop", recording.finish)}
      </div>
    );
  }
  const choosing = phase === "choosing";
  return (
    <div className={style.tools} data-place={place}>
      <button type="button" className={style.open} aria-expanded={choosing} onClick={choosing ? recording.cancel : recording.choose}>
        <i />
        {t("slides.record.name")}
      </button>
      {choosing && (
        <div className={style.menu} role="dialog" aria-label={t("slides.record.name")}>
          {choice("mic", mic, recording.toggleMic)}
          {choice("face", !!camera, () => void recording.toggleFace())}
          {error && <p role="alert">{error === "denied" || error === "noMic" ? i18n.t(`common:voice.error.${error}`) : t(`slides.record.${error}`)}</p>}
          <button type="button" className={style.go} onClick={() => void recording.start()}>
            {t("slides.record.go")}
          </button>
        </div>
      )}
    </div>
  );
};

export default RecordTools;
