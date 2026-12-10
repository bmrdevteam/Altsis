import { ReactNode, useCallback, useEffect, useId, useRef } from "react";
import usePrefersReducedMotion from "hooks/usePrefersReducedMotion";
import AlterCard from "./AlterCard";
import type { TAlterSetup } from "./setupCard";
import type { AlterStarState } from "./starState";
import style from "../Alter.module.scss";

type LiveProps = {
  readOnly?: false;
  title: string;
  intro: string;
  parts: string[];
  expanded: boolean;
  onToggle: () => void;
  primaryLabel: string;
  onStart: () => void;
  canStart: boolean;
  blockReason?: string | null;
  /** 「그냥 질문할게요」: 질문 모드로 돌아가기 */
  onAskInstead?: () => void;
  starState?: AlterStarState;
  toneClassName?: string;
  /** 펼쳤을 때 보이는 설정 본문 (SkillPrepDock) */
  children?: ReactNode;
};

type ReadOnlyProps = {
  readOnly: true;
  setup: TAlterSetup;
  toneClassName?: string;
};

export type SkillSetupCardProps = LiveProps | ReadOnlyProps;

const SummaryChips = ({ parts }: { parts: string[] }) =>
  parts.length > 0 ? (
    <div className={style.alterCardSummary}>
      {parts.map((part) => (
        <span key={part} className={style.prepSummaryChip}>
          {part}
        </span>
      ))}
    </div>
  ) : null;

/** 대화에 남는 읽기 전용 요약: "이 설정으로 시작했어요" */
const ReadOnlySetupCard = ({ setup, toneClassName }: ReadOnlyProps) => (
  <AlterCard
    tone="setup"
    status="done"
    title={setup.title || "설정"}
    ariaLabel={`${setup.title || "설정"} 설정 기록`}
    badge="시작함"
    toneClassName={toneClassName}
    summary={
      <>
        <p className={style.alterCardIntro}>이 설정으로 시작했어요.</p>
        <SummaryChips parts={setup.parts || []} />
      </>
    }
  >
    {setup.options?.length ? (
      <details className={style.alterCardDetails}>
        <summary>자세히</summary>
        <dl className={style.alterCardOptionList}>
          {setup.options.map((o) => (
            <div key={`${o.key}-${o.label}`} className={style.alterCardOption}>
              <dt>{o.label}</dt>
              <dd>{o.value}</dd>
            </div>
          ))}
        </dl>
      </details>
    ) : null}
  </AlterCard>
);

/** 대화 맨 아래의 살아 있는 설정 카드: 요약 → 바꾸기/접기 → 시작 */
const LiveSetupCard = ({
  title,
  intro,
  parts,
  expanded,
  onToggle,
  primaryLabel,
  onStart,
  canStart,
  blockReason,
  onAskInstead,
  starState = "idle",
  toneClassName,
  children,
}: LiveProps) => {
  const bodyId = useId();
  const reasonId = useId();
  const reduceMotion = usePrefersReducedMotion();
  const sectionEl = useRef<HTMLElement | null>(null);
  const setSectionEl = useCallback((el: HTMLElement | null) => {
    sectionEl.current = el;
  }, []);

  // 펼칠 때만 카드가 보이게 한다. 처음 나타날 때는 본문 끝 자동 스크롤(endRef)에 맡긴다.
  const wasExpanded = useRef(expanded);
  useEffect(() => {
    const opened = expanded && !wasExpanded.current;
    wasExpanded.current = expanded;
    if (!opened) return;
    sectionEl.current?.scrollIntoView?.({
      block: "nearest",
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [expanded, reduceMotion]);

  const showReason = !canStart && !!blockReason;

  return (
    <AlterCard
      tone="setup"
      status="live"
      title={title}
      ariaLabel={`${title} 설정`}
      starState={starState}
      toneClassName={toneClassName}
      sectionRef={setSectionEl}
      summary={
        <>
          <p className={style.alterCardIntro}>{intro}</p>
          {!expanded ? <SummaryChips parts={parts} /> : null}
        </>
      }
      actions={
        <>
          {showReason ? (
            <span id={reasonId} className={style.alterCardReason}>
              {blockReason}
            </span>
          ) : null}
          {onAskInstead ? (
            <button
              type="button"
              className={style.alterCardSecondaryBtn}
              onClick={onAskInstead}
            >
              그냥 질문할게요
            </button>
          ) : null}
          <button
            type="button"
            className={style.alterCardSecondaryBtn}
            onClick={onToggle}
            aria-expanded={expanded}
            aria-controls={bodyId}
          >
            {expanded ? "접기" : "바꾸기"}
          </button>
          <button
            type="button"
            className={style.alterCardPrimaryBtn}
            onClick={() => {
              if (canStart) onStart();
            }}
            aria-disabled={!canStart}
            aria-describedby={showReason ? reasonId : undefined}
          >
            {primaryLabel}
          </button>
        </>
      }
    >
      <div id={bodyId} className={style.alterCardBody} hidden={!expanded}>
        {expanded ? children : null}
      </div>
    </AlterCard>
  );
};

const SkillSetupCard = (props: SkillSetupCardProps) =>
  props.readOnly ? <ReadOnlySetupCard {...props} /> : <LiveSetupCard {...props} />;

export default SkillSetupCard;
