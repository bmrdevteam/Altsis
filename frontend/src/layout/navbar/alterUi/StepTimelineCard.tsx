import i18n from "i18n";
import AlterCard from "./AlterCard";
import style from "../Alter.module.scss";

type Props = {
  steps: string[];
};

/** 작업 진행 단계 타임라인. 마지막 단계만 진행 중(active), 나머지는 완료 */
const StepTimelineCard = ({ steps }: Props) => {
  if (steps.length === 0) return null;
  return (
    <AlterCard
      tone="progress"
      title={i18n.t(steps.length === 1 ? "alter:steps.workingOne" : "alter:steps.workingMany", { n: steps.length })}
      ariaLabel={i18n.t("alter:steps.aria")}
      starState="working"
    >
      <ol className={style.steps} aria-live="polite">
        {steps.map((s, i) => {
          const done = i < steps.length - 1;
          return (
            <li
              key={`${s}-${i}`}
              className={`${style.stepItem} ${
                done ? style.stepDone : style.stepActive
              }`}
            >
              <span className={style.stepMark} aria-hidden>
                {done ? "✓" : "…"}
              </span>
              <span>{s}</span>
            </li>
          );
        })}
      </ol>
    </AlterCard>
  );
};

export default StepTimelineCard;
