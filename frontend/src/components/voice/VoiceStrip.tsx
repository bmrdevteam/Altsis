import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { TVoice } from "./useVoice";
import VoiceIcon from "./VoiceIcon";
import VoiceState from "./VoiceState";
import { clock } from "./voiceWords";
import style from "./voice.module.scss";

type Props = {
  voice: TVoice;
  /** 받아쓴 글이 있는가 */
  written: boolean;
  /** 대화 정리. AI를 쓸 수 없는 사람에게는 없다 */
  notes?: { state: "none" | "making" | "made" | "kept" | "failed"; make: () => void; undo: () => void };
  onClose: () => void;
  /** 아직 바뀔 수 있는 말(문서 안에 보일 수 없는 편집기) */
  partial?: string;
};

type TButton = "pause" | "resume" | "end" | "cancel" | "again" | "undo" | "notes" | "making";

/** 한 줄에 보일 만큼, 방금 한 말 쪽을 남긴다 */
const PARTIAL_CHARS = 40;

/** 문서와 한글의 도구 줄 아래에 펼치는 한 줄 */
const VoiceStrip = ({ voice, written, notes, onClose, partial }: Props) => {
  const { t } = useTranslation("common");
  const { phase, error, start, pause, finish } = voice;
  const button = (name: TButton, onClick: () => void, kind?: "main" | "dark", off = false) => (
    <button type="button" className={style.button} data-kind={kind} onClick={onClick} disabled={off}>
      {t(`voice.${name}` as const)}
    </button>
  );
  const close = (
    <button type="button" className={style.icon} title={t("voice.close")} aria-label={t("voice.close")} onClick={onClose}>
      <VoiceIcon name="close" />
    </button>
  );
  const row = (calm: boolean, children: ReactNode) => (
    <div className={style.strip} data-calm={calm || undefined} data-partial={!!partial || undefined} role="status" aria-live="off">
      {children}
    </div>
  );
  const resume = () => void start();

  if (phase === "idle" && !error) return null;
  if (phase === "idle") {
    return row(
      true,
      <>
        <VoiceState voice={voice} />
        {button("again", resume)}
        {close}
      </>,
    );
  }
  if (phase === "done") {
    const state = notes?.state ?? "none";
    const made = state === "made" || state === "kept";
    return row(
      true,
      <>
        <span className={style.say} role={state === "failed" ? "alert" : undefined}>
          {made ? t("voice.made") : state === "failed" ? t("voice.error.notes") : t("voice.written", { time: clock(voice.seconds) })}
        </span>
        {state === "made" && notes && button("undo", notes.undo)}
        {!made && button("resume", resume, undefined, state === "making")}
        {notes && written && !made && button(state === "making" ? "making" : "notes", notes.make, "main", state === "making")}
        {close}
      </>,
    );
  }
  return row(
    phase === "loading",
    <>
      <VoiceState voice={voice} />
      {partial && (
        <span className={style.partial}>
          <span>{partial.slice(-PARTIAL_CHARS)}</span>
        </span>
      )}
      {phase === "live" && button("pause", () => void pause())}
      {phase === "paused" && button("resume", resume)}
      {phase !== "ending" && button(phase === "loading" ? "cancel" : "end", () => void finish(), phase === "loading" ? undefined : "dark")}
    </>,
  );
};

export default VoiceStrip;
