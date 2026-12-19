/**
 * 입력란 위 「AI 작업 요청」 칩(시안 화면 1·4). 켜면 고르는 것: 새 문서, 새 활동, 이 화면 고치기(문서·활동을 연 화면).
 * 켠 채로 보내는 말은 서버가 어느 길로도 보내기 전에 갈라 요청만 만든다(services/alterAiTask.js). 한 번 보내면 꺼진다.
 * 교사에게만, 학원 스위치 없이 보인다(2026-12-19 선생님 결정).
 */
import { useState } from "react";
import style from "./AiTask.module.scss";
import { AI_TASK_NAME, modeLabel, reviseFromDraft, TAiTaskMode } from "./aiTask";

type Props = {
  value: TAiTaskMode | null;
  onChange: (mode: TAiTaskMode | null) => void;
  /** 화면에 연 문서·활동을 고칠 거리로. 없으면 「이 화면 고치기」를 보이지 않는다. */
  screenSource?: () => TAiTaskMode | null;
  student?: boolean;
  disabled?: boolean;
};

const ICON = (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v12M7 8l5-5 5 5" />
    <path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
  </svg>
);

const AiTaskChip = ({ value, onChange, screenSource, student, disabled }: Props) => {
  const [menu, setMenu] = useState(false);
  if (student) return null;
  if (value) {
    return (
      <button type="button" className={`${style.chip} ${style.chipOn}`} aria-pressed disabled={disabled} title="다음에 보내는 말은 Alter가 쓰지 않고 AI 작업 요청이 돼요. 누르면 꺼요." onClick={() => onChange(null)}>
        {ICON}
        {modeLabel(value)} ✕
      </button>
    );
  }
  if (!menu) {
    return (
      <button type="button" className={style.chip} aria-pressed={false} disabled={disabled} title="쓰시는 AI 앱에 일을 보내고 답변을 가져와요." onClick={() => setMenu(true)}>
        {ICON}
        {AI_TASK_NAME}
      </button>
    );
  }
  const screen = screenSource?.() || null;
  const pick = (mode: TAiTaskMode) => {
    setMenu(false);
    onChange(mode);
  };
  return (
    <>
      <button type="button" className={style.chip} disabled={disabled} onClick={() => pick({ kind: "document" })}>
        새 문서
      </button>
      <button type="button" className={style.chip} disabled={disabled} onClick={() => pick({ kind: "activity" })}>
        새 활동
      </button>
      {screen ? (
        <button type="button" className={style.chip} disabled={disabled} onClick={() => pick(screen)}>
          이 화면 고치기
        </button>
      ) : null}
      <button type="button" className={style.chip} onClick={() => setMenu(false)}>
        닫기
      </button>
    </>
  );
};

export default AiTaskChip;

/** 초안 카드 아래 「AI 작업으로 고치기」(시안 화면 4). 누르면 칩이 「고치기」로 켜지고 입력란으로 간다. */
export const AiTaskReviseButton = ({ draft, student, onPick }: { draft: unknown; student?: boolean; onPick: (mode: TAiTaskMode) => void }) => {
  const mode = student ? null : reviseFromDraft(draft);
  if (!mode) return null;
  return (
    <button type="button" className={style.revise} onClick={() => onPick(mode)}>
      {ICON}AI 작업으로 고치기
    </button>
  );
};
