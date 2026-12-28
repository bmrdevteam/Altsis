import i18n from "i18n";
import { useId, useState } from "react";
import AnswerIcon from "./answerIcons";
import type { TCardLook } from "./cardTone";
import OriginalText from "./OriginalText";
import { compactSteps, type TThinkingStep } from "./ThinkingLine";
import { stepLineParts, stepLineText } from "./stepView";
import ToneCard from "./ToneCard";
import tone from "./ToneCard.module.scss";

type Props = { look: TCardLook; title: string; steps: string[]; views: TThinkingStep[]; onStop: () => void };

/** 「평가 초안 작성 중 (2/3묶음)」처럼 몇 가운데 몇째인지 말하는 줄이면 그만큼, 아니면 모름. */
export const stepProgress = (text: string): number | "busy" => {
  const [, at, total] = /\((\d+)\/(\d+)/.exec(text) || [];
  return Number(total) > 0 ? (Number(at) - 0.5) / Number(total) : "busy";
};

/** 스킬이 일하는 동안의 카드: 설정 카드와 같은 색 그대로, 그림 둘레에 진행 고리가 돌고 지금 하는 일이 한 줄로 보인다. */
const WorkingCard = ({ look, title, steps, views, onStop }: Props) => {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const lines = compactSteps(steps);
  const last = lines[lines.length - 1] || "";
  const viewOf = (text: string) => [...views].reverse().find((one) => one.text === text)?.view;
  return (
    <ToneCard
      {...look}
      title={title}
      sub={last ? stepLineText(last, viewOf(last)) : i18n.t("alter:panel.working")}
      ariaLabel={title}
      progress={stepProgress(last)}
      toggle={{ expanded: open, onToggle: () => setOpen((v) => !v), controls: listId }}
      live
      actions={
        <button type="button" className={tone.round} aria-label={i18n.t("alter:panel.stop")} title={i18n.t("alter:panel.stop")} onClick={onStop}>
          <AnswerIcon name="stop" />
        </button>
      }
    >
      <ol id={listId} hidden={!open} className={tone.steps}>
        {lines.map((line, index) => {
          const parts = stepLineParts(line, viewOf(line));
          return (
            <li key={`${index}-${line}`}>
              {parts.text}
              <OriginalText text={parts.original} />
            </li>
          );
        })}
      </ol>
    </ToneCard>
  );
};

export default WorkingCard;
