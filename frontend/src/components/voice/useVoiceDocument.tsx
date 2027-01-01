/** 문서와 한글이 함께 쓰는 말로 쓰기: 도구 줄의 단추, 그 아래 한 줄, 회의록 정리. 글을 넣는 법만 편집기마다 다르다(TVoiceTarget). */
import { ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import ribbon from "components/editorRibbon/ribbon.module.scss";
import { useAuthMaybe } from "contexts/authContext";
import useAlterEnabled from "hooks/useAlterEnabled";
import { alterPlaceOf } from "utils/alterPlace";
import { requestMinutes, TMinutes } from "./minutes";
import useVoice from "./useVoice";
import VoiceIcon from "./VoiceIcon";
import { supportsVoice } from "./voiceLib";
import { TPiece } from "./voiceWords";
import VoiceStrip from "./VoiceStrip";

export type TVoiceTarget = {
  /** 지금 커서 자리부터 쓴다 */
  begin: () => void;
  write: (pieces: TPiece[]) => void;
  /** 아직 바뀔 수 있는 말. 문서 안에 흐리게 보일 수 있는 편집기만 */
  hint?: (text: string) => void;
  /** @param onTouched 그 뒤에 글을 더 고쳐 회의록만 되돌릴 수 없게 됐다 */
  addMinutes: (minutes: TMinutes, onTouched: () => void) => void;
  removeMinutes: () => void;
};

type Options = {
  target: TVoiceTarget;
  /** 단추를 둘 수 있는가 */
  on: boolean;
  /** 말을 넣을 자리가 없다. 눌러 달라고 한다 */
  stuck?: boolean;
};

const useVoiceDocument = ({ target, on, stuck }: Options): { button: ReactNode; strip: ReactNode } => {
  const { t } = useTranslation("common");
  const auth = useAuthMaybe();
  const alter = useAlterEnabled();
  const place = auth ? alterPlaceOf({ school: auth.currentSchool, season: auth.currentSeason, registration: auth.currentRegistration }) : "";
  const [supported] = useState(supportsVoice);
  const [partial, setPartial] = useState("");
  const [state, setState] = useState<"none" | "making" | "made" | "kept" | "failed">("none");
  /** 정리할 글. 사람이 고친 글이 아니라 들은 그대로다 */
  const [said, setSaid] = useState("");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const voice = useVoice({
    onPieces: (pieces) => {
      setSaid((was) => pieces.reduce((text, { text: next, join, paragraph }) => text + (!text || join ? "" : paragraph ? "\n" : " ") + next, was));
      target.write(pieces);
    },
    onPartial: (text) => (target.hint ? target.hint(text) : setPartial(text)),
  });
  const { phase, error, start, finish, reset } = voice;
  // 마크다운 창으로 바꾸는 것처럼 쓸 자리가 사라지면 마친다
  useEffect(() => {
    if (!on) void finish();
  }, [on, finish]);

  const begin = () => {
    if (phase === "live" || phase === "paused" || phase === "loading") {
      void finish();
      return;
    }
    if (phase === "idle") {
      setSaid("");
      setState("none");
      target.begin();
    }
    void start();
  };
  const make = async () => {
    setState("making");
    try {
      const minutes = await requestMinutes(place, said);
      if (!alive.current) return;
      if (!minutes.agenda.length && !minutes.decisions.length && !minutes.todos.length) throw new Error("NO_MINUTES");
      setState("made");
      target.addMinutes(minutes, () => alive.current && setState((was) => (was === "made" ? "kept" : was)));
    } catch (failure) {
      console.error(failure);
      if (alive.current) setState("failed");
    }
  };
  const close = () => {
    reset();
    setState("none");
  };

  if (!supported || !on) return { button: null, strip: null };
  return {
    button: (
      <button type="button" className={ribbon.icon} title={t("voice.write")} aria-label={t("voice.write")} aria-pressed={phase === "live"} disabled={phase === "ending"} onClick={begin}>
        <VoiceIcon name="mic" />
      </button>
    ),
    strip: (phase !== "idle" || error) && (
      <VoiceStrip
        voice={voice}
        partial={stuck ? t("voice.place") : partial}
        written={!!said}
        onClose={close}
        minutes={
          alter && place && auth?.currentRegistration?.role !== "student"
            ? {
                state,
                make: () => void make(),
                undo: () => {
                  target.removeMinutes();
                  setState("none");
                },
              }
            : undefined
        }
      />
    ),
  };
};

export default useVoiceDocument;
