/**
 * 인공지능 사고 과정을 한 줄로 보인다(피클 방식).
 * 작업 중에는 지금 단계 한 줄만, 끝난 답에는 "생각 과정 n단계"로 접어 두고 누르면 모아 본다.
 */
import i18n from "i18n";
import { useId, useState } from "react";
import style from "../Alter.module.scss";
import { foldLegacyThinking } from "./thinkingSteps";

// 화면 패널이 생각 과정 줄을 이 한 곳에서 가져가게 한다.
export { foldStep, keptSteps, shownSteps } from "./thinkingSteps";
export type { TThinkingStep } from "./thinkingSteps";

type Props = {
  steps: string[];
  /** 아직 작업 중인가. 작업 중이면 마지막 단계를 진행 중으로 보인다. */
  live?: boolean;
};

/** 같은 문구가 연달아 오면 한 번만 둔다. */
export const compactSteps = (steps: string[]) =>
  steps
    .map((step) => String(step || "").trim())
    .filter(Boolean)
    .filter((step, index, list) => index === 0 || list[index - 1] !== step);

/**
 * 서버에 저장된 생각 과정을 말풍선용으로. 줄이 없으면(예전 답) undefined.
 * 진행 중 줄과 결과 줄을 둘 다 저장하던 때의 기록도 한 단계 한 줄로 합쳐 보인다.
 */
export const storedThinking = (value: unknown): string[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const list = foldLegacyThinking(compactSteps(value.filter((step): step is string => typeof step === "string")));
  return list.length ? list : undefined;
};

const ThinkingLine = ({ steps, live = false }: Props) => {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const list = compactSteps(steps);
  if (!list.length) return null;
  const current = list[list.length - 1];
  const label = live ? current : i18n.t("alter:steps.thinking", { n: list.length });

  return (
    <div className={style.thinking}>
      <button
        type="button"
        className={style.thinkingLine}
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={listId}
      >
        {live ? <span className={style.confirmSpinner} aria-hidden /> : <span aria-hidden>✓</span>}
        <span className={style.thinkingText} aria-live={live ? "polite" : undefined}>
          {label}
        </span>
        <span className={style.thinkingChevron} aria-hidden>
          {open ? "▾" : "▸"}
        </span>
      </button>
      {open ? (
        <ol id={listId} className={style.thinkingList}>
          {list.map((step, index) => (
            <li key={`${index}-${step}`}>{step}</li>
          ))}
        </ol>
      ) : null}
    </div>
  );
};

export default ThinkingLine;
