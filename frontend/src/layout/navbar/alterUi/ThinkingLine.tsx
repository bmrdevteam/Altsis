/**
 * 인공지능이 한 일. 작업 중에는 단계를 위에서 아래로 이어 보이고(StepList), 끝난 답에는 한 줄로 접어 두고 누르면 모아 본다.
 */
import i18n from "i18n";
import { useId, useState } from "react";
import AnswerIcon from "./answerIcons";
import style from "../Alter.module.scss";
import answer from "./AnswerActions.module.scss";
import { foldLegacyThinking, type TThinkingStep as TStep } from "./thinkingSteps";
import StepList, { stepLines } from "./StepList";
import { stepLineText } from "./stepView";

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

/** 일하는 동안 펼쳐 두는 단계 수. 더 많으면 앞의 것은 접는다. */
const LIVE_MAX = 4;
const viewOfLast = (list: string[], views: TStep[] | undefined) => [...(views || [])].reverse().find((one) => String(one.text || "").trim() === list[list.length - 1])?.view;

const ThinkingLine = ({ steps, live = false, views }: Props) => {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const list = compactSteps(steps);
  // 다른 언어 화면에서 옮길 글이 없는 줄(옛 대화의 한국어 저장본)도 목록에서 빼지 않는다 — 원문을 펼쳐 볼 수 있다.
  const lines = stepLines(list, views, live);
  if (!list.length) return null;
  if (live) {
    // 옮길 글이 없는 진행 줄은 일반 문구로 보인다.
    if (!stepLineText(list[list.length - 1], viewOfLast(list, views))) lines.push({ name: i18n.t("alter:stepLine.working") });
    const early = open ? 0 : Math.max(0, lines.length - LIVE_MAX);
    return (
      <div className={style.thinking}>
        {early ? (
          <button type="button" className={style.thinkingLine} aria-expanded={false} aria-controls={listId} onClick={() => setOpen(true)}>
            {i18n.t("alter:steps.earlier", { n: early })}
          </button>
        ) : null}
        <div aria-live="polite">
          <StepList id={listId} lines={lines.slice(early)} live />
        </div>
      </div>
    );
  }
  // 끝난 답은 한 일의 이름만 적는다(「하루 정리, 내 할 일」). 결과를 낸 단계가 먼저이고, 많으면 마지막 둘과 나머지 수.
  // 결과 없이 지나간 단계나 화면 언어로 옮길 글이 없는 줄(원문만 있는 줄)뿐이면 세기만 한다.
  const count = i18n.t(list.length === 1 ? "alter:steps.thinkingOne" : "alter:steps.thinkingMany", { n: list.length });
  const told = lines.filter((line) => line.result && !line.original).slice(-2);
  const names = told.map((line) => line.name).join(", ");
  const did = !names ? count : lines.length > told.length ? i18n.t("alter:prep.andMore", { name: names, n: lines.length - told.length }) : names;

  return (
    <div className={style.thinking}>
      <button type="button" className={style.thinkingLine} onClick={() => setOpen((value) => !value)} disabled={!lines.length} aria-expanded={open} aria-controls={listId}>
        {names ? <span className={answer.srOnly}>{count}</span> : null}
        <span className={style.thinkingText}>{did}</span>
        {lines.length ? (
          <span className={style.thinkingChevron} aria-hidden>
            <AnswerIcon name={open ? "up" : "chevron"} size={16} />
          </span>
        ) : null}
      </button>
      {open && lines.length ? (
        <div className={style.thinkingList}>
          <StepList id={listId} lines={lines} />
        </div>
      ) : null}
    </div>
  );
};

export default ThinkingLine;
