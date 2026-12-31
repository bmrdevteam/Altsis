import i18n from "i18n";
import { useId, useState } from "react";
import type { TCardLook } from "./cardTone";
import { compactSteps, type TThinkingStep } from "./ThinkingLine";
import { nowText, RollingText } from "./LiveLine";
import StepList, { stepLines } from "./StepList";
import ToneCard from "./ToneCard";
import tone from "./ToneCard.module.scss";
import own from "./StepList.module.scss";

type Props = { look: TCardLook; title: string; steps: string[]; views: TThinkingStep[]; onStop: () => void };

/** 「평가 초안 작성 중 (2/3묶음)」처럼 몇 가운데 몇째인지 말하는 줄이면 그만큼, 아니면 모름. */
export const stepProgress = (text: string): number | "busy" => {
  const [, at, total] = /\((\d+)\/(\d+)/.exec(text) || [];
  return Number(total) > 0 ? (Number(at) - 0.5) / Number(total) : "busy";
};

/** 스킬이 일하는 동안의 카드: 설정 카드와 같은 그림 그대로, 그 둘레에 진행 고리가 돌고 이름 아래에 지금 하는 일이 보인다. 누르면 한 일이 펼쳐진다. */
const WorkingCard = ({ look, title, steps, views, onStop }: Props) => {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const lines = compactSteps(steps);
  const last = lines[lines.length - 1] || "";
  return (
    <ToneCard
      {...look}
      title={title}
      sub={open ? i18n.t("alter:panel.working") : <RollingText text={nowText(lines, views)} />}
      ariaLabel={title}
      progress={stepProgress(last)}
      toggle={{ expanded: open, onToggle: () => setOpen((v) => !v), controls: listId }}
      live
      actions={
        <button type="button" className={tone.soft} onClick={onStop}>
          {i18n.t("alter:panel.stop")}
        </button>
      }
    >
      <div id={listId} hidden={!open || !lines.length} className={own.steps}>
        <StepList lines={stepLines(lines, views, true)} live />
      </div>
    </ToneCard>
  );
};

export default WorkingCard;
