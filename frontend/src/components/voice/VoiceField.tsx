/** 채팅과 Alter의 입력칸에 말로 쓰기. 말은 쓰던 글 뒤에 이어지고, 보내는 것은 사람이 한다. */
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import useVoice from "./useVoice";
import VoiceIcon from "./VoiceIcon";
import VoiceState from "./VoiceState";
import { supportsVoice } from "./voiceLib";
import { appendSpoken } from "./voiceWords";
import style from "./voice.module.scss";

type Props = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** 말하는 동안에는 이 줄이 입력칸의 단추들을 대신한다 */
  onBusy: (busy: boolean) => void;
  /** 말하기를 마친 글 */
  onDone: (value: string) => void;
};

const VoiceField = ({ value, onChange, disabled, onBusy, onDone }: Props) => {
  const { t } = useTranslation("common");
  const latest = useRef({ value, onChange, onBusy, onDone });
  latest.current = { value, onChange, onBusy, onDone };
  /** 말하기 전에 쓰던 글 */
  const written = useRef("");
  /** 다 들은 말 */
  const spoken = useRef("");
  /** 이번에 말로 채운 글들. 여기 없는 글이 오면 바깥에서 바꾼 것이다(고칠 메시지를 골랐을 때) */
  const filled = useRef(new Set<string>());
  const [supported] = useState(supportsVoice);
  const fill = (partial = "") => {
    const next = appendSpoken(written.current, appendSpoken(spoken.current, partial));
    filled.current.add(next);
    latest.current.onChange(next);
  };

  const voice = useVoice({
    onPieces: (pieces) => {
      pieces.forEach(({ text, join }) => {
        spoken.current = join ? spoken.current + text : appendSpoken(spoken.current, text);
      });
      fill();
    },
    onPartial: fill,
  });
  const { phase, error, start, finish, reset } = voice;
  /** 단추 자리를 돌려주고 글을 넘긴다 */
  const leave = useCallback(
    (text: string) => {
      reset();
      latest.current.onDone(text);
    },
    [reset],
  );
  const busy = phase !== "idle" || !!error;

  useEffect(() => {
    latest.current.onBusy(busy);
  }, [busy]);
  useEffect(() => {
    if (!busy || filled.current.has(value)) return;
    written.current = value;
    spoken.current = "";
    filled.current.add(value);
  }, [busy, value]);
  useEffect(() => {
    if (phase !== "done") return;
    leave(appendSpoken(written.current, spoken.current));
  }, [phase, leave]);

  if (!supported) return null;
  if (!busy) {
    return (
      <button
        type="button"
        className={style.round}
        disabled={disabled}
        title={t("voice.write")}
        aria-label={t("voice.write")}
        onClick={() => {
          written.current = latest.current.value;
          spoken.current = "";
          filled.current = new Set([latest.current.value]);
          void start();
        }}
      >
        <VoiceIcon name="mic" size={20} />
      </button>
    );
  }
  /** 그만둔다. 말한 것을 지우고, 안 된 까닭을 닫는 것이면 그때까지 쓴 글은 둔다 */
  const close = () => leave(error ? appendSpoken(written.current, spoken.current) : written.current);
  const closeName = t(error ? "voice.close" : "voice.clear");
  return (
    <div className={style.row} role="status" aria-live="off">
      <button type="button" className={style.round} title={closeName} aria-label={closeName} onClick={close}>
        <VoiceIcon name="close" size={20} />
      </button>
      <VoiceState voice={voice} />
      {!error && phase !== "loading" && (
        <button type="button" className={style.round} data-kind="main" disabled={phase === "ending"} title={t("voice.end")} aria-label={t("voice.end")} onClick={() => void finish()}>
          <VoiceIcon name="check" size={20} />
        </button>
      )}
    </div>
  );
};

export default VoiceField;
