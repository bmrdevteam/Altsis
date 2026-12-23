import i18n from "i18n";
import { Fragment, ReactNode, useCallback, useEffect, useId, useRef } from "react";
import usePrefersReducedMotion from "hooks/usePrefersReducedMotion";
import AlterCard from "./AlterCard";
import type { TAlterSetup } from "./setupCard";
import type { AlterStarState } from "./starState";
import { plainSetupWord, setupLineText, setupOptionValue } from "./setupWords";
import style from "../Alter.module.scss";
import line from "./SetupLine.module.scss";
import { aiTaskName } from "./aiTask";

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
  /** 「AI 작업 요청」: 같은 계획으로 내 AI 앱에 보낼 요청을 만든다. 이 일을 맡길 수 없으면 없다. */
  onAiTask?: () => void;
  /** 일할 자리(화면 이름). 빠진 재료가 있을 때 세 줄 가운데 둘째 줄. */
  where?: string;
};

type ReadOnlyProps = {
  readOnly: true;
  setup: TAlterSetup;
  toneClassName?: string;
};

export type SkillSetupCardProps = LiveProps | ReadOnlyProps;

/**
 * 대화에 남는 설정 기록: 사용자 메시지 바로 아래 한 줄("양식 응답 쓰기 · 있는 내용 다듬기 · 4칸 ▸").
 * 예전에는 메시지 위에 따로 떠 있는 카드라 무엇의 설정인지 잘 안 보였다(시안 E1). 누르면 자세한 설정이 펼쳐진다.
 */
const ReadOnlySetupCard = ({ setup }: ReadOnlyProps) => {
  const text = setupLineText(setup.title || i18n.t("alter:setup.settings"), setup.parts || []);
  if (!setup.options?.length) {
    return <p className={line.setupLine} data-setup-line="">{text}</p>;
  }
  return (
    <details className={line.setupLine} data-setup-line="">
      <summary aria-label={i18n.t("alter:setup.startedAria", { text })}>{text}</summary>
      <dl className={line.options}>
        {setup.options.map((o) => (
          <Fragment key={`${o.key}-${o.label}`}>
            <dt>{plainSetupWord(o.label)}</dt>
            <dd>{setupOptionValue(o)}</dd>
          </Fragment>
        ))}
      </dl>
    </details>
  );
};

/**
 * 대화 맨 아래의 살아 있는 계획 카드(2026-12-20 1b, 선생님 결정 「권하는 안」).
 * - 재료가 다 있으면 한 줄: 「양식 응답 쓰기 · 4칸 · 이 화면」 + 작은 「AI 작업 요청」 + 시작 단추. 줄을 누르면 설정이 펼쳐진다.
 * - 빠진 재료가 있으면 세 줄(할 일·자리·빠진 것). 빠진 줄을 누르면 설정이 펼쳐져 바로 채운다.
 * - 펼치면 예전처럼 설정 본문과 「접기」.
 */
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
  onAiTask,
  where,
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
  const missing = !expanded && !canStart;
  const short = !expanded && canStart;

  const startButton = (
    <button
      type="button"
      className={style.alterCardPrimaryBtn}
      onClick={() => {
        if (canStart) onStart();
      }}
      aria-disabled={!canStart}
      aria-describedby={showReason && expanded ? reasonId : undefined}
    >
      {primaryLabel}
    </button>
  );
  const aiTaskButton =
    onAiTask && canStart ? (
      <button type="button" className={style.alterCardSecondaryBtn} onClick={onAiTask}>
        {aiTaskName()}
      </button>
    ) : null;
  const toggleProps = { onClick: onToggle, "aria-expanded": expanded, "aria-controls": bodyId };

  const summary = short ? null : missing ? (
    <dl className={line.planLines}>
      <dt>{i18n.t("alter:plan.task")}</dt>
      <dd>{setupLineText(title, parts)}</dd>
      <dt>{i18n.t("alter:plan.place")}</dt>
      <dd>{where || i18n.t("alter:setup.thisScreen")}</dd>
      <dt>{i18n.t("alter:plan.missing")}</dt>
      <dd>
        <button type="button" className={line.planMissing} {...toggleProps}>
          {blockReason || i18n.t("alter:setup.settings")}
        </button>
      </dd>
    </dl>
  ) : (
    <p className={style.alterCardIntro}>{intro}</p>
  );

  return (
    <AlterCard
      tone="setup"
      status="live"
      title={
        short ? (
          <button type="button" className={line.planLine} {...toggleProps}>
            {setupLineText(title, [...parts, ...(where ? [where] : [])])}
          </button>
        ) : (
          title
        )
      }
      ariaLabel={i18n.t("alter:setup.namedSettings", { title })}
      starState={starState}
      toneClassName={toneClassName}
      sectionRef={setSectionEl}
      summary={summary}
      actions={
        expanded ? (
          <>
            {showReason ? (
              <span id={reasonId} className={style.alterCardReason}>
                {blockReason}
              </span>
            ) : null}
            {onAskInstead ? (
              <button type="button" className={style.alterCardSecondaryBtn} onClick={onAskInstead}>
                {i18n.t("alter:setup.justAsk")}
              </button>
            ) : null}
            <button type="button" className={style.alterCardSecondaryBtn} {...toggleProps}>
              {i18n.t("alter:ui.collapse")}
            </button>
            {aiTaskButton}
            {startButton}
          </>
        ) : (
          <>
            {aiTaskButton}
            {startButton}
          </>
        )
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
