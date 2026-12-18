import { Fragment, ReactNode, useCallback, useEffect, useId, useRef } from "react";
import usePrefersReducedMotion from "hooks/usePrefersReducedMotion";
import AlterCard from "./AlterCard";
import type { TAlterSetup } from "./setupCard";
import type { AlterStarState } from "./starState";
import { plainSetupWord, setupLineText } from "./setupWords";
import style from "../Alter.module.scss";
import line from "./SetupLine.module.scss";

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
          {plainSetupWord(part)}
        </span>
      ))}
    </div>
  ) : null;

/**
 * 대화에 남는 설정 기록: 사용자 메시지 바로 아래 한 줄("양식 응답 쓰기 · 있는 내용 다듬기 · 4칸 ▸").
 * 예전에는 메시지 위에 따로 떠 있는 카드라 무엇의 설정인지 잘 안 보였다(시안 E1). 누르면 자세한 설정이 펼쳐진다.
 */
const ReadOnlySetupCard = ({ setup }: ReadOnlyProps) => {
  const text = setupLineText(setup.title || "설정", setup.parts || []);
  if (!setup.options?.length) {
    return <p className={line.setupLine} data-setup-line="">{text}</p>;
  }
  return (
    <details className={line.setupLine} data-setup-line="">
      <summary aria-label={`${text}, 이 설정으로 시작했어요. 자세히 보기`}>{text}</summary>
      <dl className={line.options}>
        {setup.options.map((o) => (
          <Fragment key={`${o.key}-${o.label}`}>
            <dt>{plainSetupWord(o.label)}</dt>
            <dd>{plainSetupWord(o.value)}</dd>
          </Fragment>
        ))}
      </dl>
    </details>
  );
};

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
