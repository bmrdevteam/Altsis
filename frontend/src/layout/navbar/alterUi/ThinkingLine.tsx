/**
 * 인공지능 사고 과정을 한 줄로 보인다(피클 방식).
 * 작업 중에는 지금 단계 한 줄만, 끝난 답에는 "생각 과정 n단계"로 접어 두고 누르면 모아 본다.
 */
import i18n from "i18n";
import { useId, useState } from "react";
import AnswerIcon from "./answerIcons";
import style from "../Alter.module.scss";
import answer from "./AnswerActions.module.scss";
import { foldLegacyThinking, type TThinkingStep as TStep } from "./thinkingSteps";
import { stepLineParts, stepLineText } from "./stepView";
import OriginalText from "./OriginalText";

// 화면 패널이 생각 과정 줄을 이 한 곳에서 가져가게 한다.
export { foldStep, keptSteps, shownSteps } from "./thinkingSteps";
export type { TThinkingStep } from "./thinkingSteps";

type Props = {
  steps: string[];
  /** 아직 작업 중인가. 작업 중이면 마지막 단계를 진행 중으로 보인다. */
  live?: boolean;
  /** 스트림에서 받은 줄의 화면용 정보(도구 id·상태). 있으면 다른 언어 화면에서 도구 줄을 그 언어로 그린다. */
  views?: TStep[];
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

const ThinkingLine = ({ steps, live = false, views }: Props) => {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const list = compactSteps(steps);
  if (!list.length) return null;
  const viewOf = new Map((views || []).map((item) => [String(item.text || "").trim(), item.view]));
  const shown = (step: string) => stepLineText(step, viewOf.get(step));
  // 다른 언어 화면에서 옮길 글이 없는 줄(옛 대화의 한국어 저장본)도 목록에서 빼지 않는다 — 원문을 펼쳐 볼 수 있다.
  const lines = list.map((step) => stepLineParts(step, viewOf.get(step))).filter((line) => line.text);
  // 끝난 답은 한 일을 바로 적는다(「자기평가 읽기, 초안 쓰기」). 많으면 마지막 둘과 나머지 수.
  // 화면 언어로 옮길 글이 없는 줄(원문만 있는 줄)은 세기만 한다.
  const count = i18n.t(list.length === 1 ? "alter:steps.thinkingOne" : "alter:steps.thinkingMany", { n: list.length });
  const told = lines.filter((line) => !line.original).slice(-2);
  const names = told.map((line) => line.text).join(", ");
  const did = !names ? count : lines.length > told.length ? i18n.t("alter:prep.andMore", { name: names, n: lines.length - told.length }) : names;
  const label = live ? shown(list[list.length - 1]) || i18n.t("alter:stepLine.working") : did;

  return (
    <div className={style.thinking}>
      <button
        type="button"
        className={style.thinkingLine}
        onClick={() => setOpen((value) => !value)}
        disabled={!lines.length}
        aria-expanded={open}
        aria-controls={listId}
      >
        {live ? <span className={style.confirmSpinner} aria-hidden /> : null}
        {live || !names ? null : <span className={answer.srOnly}>{count}</span>}
        <span className={style.thinkingText} aria-live={live ? "polite" : undefined}>
          {label}
        </span>
        {lines.length ? (
          <span className={style.thinkingChevron} aria-hidden>
            <AnswerIcon name={open ? "up" : "chevron"} size={16} />
          </span>
        ) : null}
      </button>
      {open && lines.length ? (
        <ol id={listId} className={style.thinkingList}>
          {lines.map((line, index) => (
            <li key={`${index}-${line.text}`}>{line.text}<OriginalText text={line.original} /></li>
          ))}
        </ol>
      ) : null}
    </div>
  );
};

export default ThinkingLine;
