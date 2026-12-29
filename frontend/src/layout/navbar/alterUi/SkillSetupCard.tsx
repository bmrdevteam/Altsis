import i18n from "i18n";
import { Fragment, ReactNode, useCallback, useEffect, useId, useRef } from "react";
import usePrefersReducedMotion from "hooks/usePrefersReducedMotion";
import type { TCardLook } from "./cardTone";
import { PrepRows } from "./PrepSection";
import type { TAlterSetup } from "./setupCard";
import { plainSetupWord, setupLineText, setupOptionValue } from "./setupWords";
import ToneCard from "./ToneCard";
import card from "./ToneCard.module.scss";
import line from "./SetupLine.module.scss";
import { aiTaskName } from "./aiTask";

type LiveProps = {
  readOnly?: false;
  look: TCardLook;
  title: string;
  parts: string[];
  expanded: boolean;
  onToggle: () => void;
  /** 시작 단추 이름. 없으면 단추 없이 입력란의 보내기로 시작한다 */
  primaryLabel?: string;
  onStart: () => void;
  canStart: boolean;
  /** 시작할 수 없는 까닭. 머리의 보조 줄에 붉게 보이고, 누르면 설정이 펼쳐진다. */
  blockReason?: string | null;
  /** 펼쳤을 때 이름 아래에 보일 자리(수업·보드 이름) */
  place?: string;
  /** 「취소」: 질문 모드로 돌아가기 */
  onAskInstead?: () => void;
  /** 설정 줄들(SkillPrepDock) */
  children?: ReactNode;
  /** 「AI 작업 요청」: 같은 계획으로 내 AI 앱에 보낼 요청을 만든다. 이 일을 맡길 수 없으면 없다. */
  onAiTask?: () => void;
};

type ReadOnlyProps = {
  readOnly: true;
  setup: TAlterSetup;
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
 * 대화 맨 아래의 살아 있는 스킬 카드: 머리 한 줄에 [그림 · 이름 · 취소와 시작 단추]가 모두 있다.
 * 그 아래에 고를 것이 한 줄씩 있고, 줄을 누르면 그 자리에서 고르는 칩이 열린다(PrepSection).
 */
const LiveSetupCard = ({ look, title, parts, expanded, onToggle, primaryLabel, onStart, canStart, blockReason, place, onAskInstead, children, onAiTask }: LiveProps) => {
  const bodyId = useId();
  const reasonId = useId();
  const reduceMotion = usePrefersReducedMotion();
  const cardEl = useRef<HTMLElement | null>(null);
  const setCardEl = useCallback((el: HTMLElement | null) => {
    cardEl.current = el;
  }, []);

  // 펼칠 때만 카드가 보이게 한다. 처음 나타날 때는 본문 끝 자동 스크롤(endRef)에 맡긴다.
  const wasExpanded = useRef(expanded);
  useEffect(() => {
    const opened = expanded && !wasExpanded.current;
    wasExpanded.current = expanded;
    if (!opened) return;
    cardEl.current?.scrollIntoView?.({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
  }, [expanded, reduceMotion]);

  const reason = canStart ? "" : blockReason || "";
  const settings = i18n.t("alter:setup.settings");
  const sub = (expanded && place) || setupLineText("", parts) || settings;

  return (
    <ToneCard
      {...look}
      title={title}
      sub={reason ? <span id={reasonId} className={card.need}>{reason}</span> : sub}
      ariaLabel={i18n.t("alter:setup.namedSettings", { title })}
      toggle={{ expanded, onToggle, controls: bodyId }}
      cardRef={setCardEl}
      actions={
        <>
          {onAskInstead ? (
            <button type="button" className={card.soft} title={i18n.t("alter:setup.justAsk")} onClick={onAskInstead}>
              {i18n.t("alter:ui.cancel")}
            </button>
          ) : null}
          {primaryLabel ? (
            <button type="button" className={card.primary} onClick={() => canStart && onStart()} aria-disabled={!canStart} aria-describedby={reason ? reasonId : undefined}>
              {primaryLabel}
            </button>
          ) : null}
        </>
      }
    >
      <div id={bodyId} hidden={!expanded}>
        {expanded ? (
          <PrepRows>
            {children}
            {canStart && onAiTask ? (
              <div className={`${card.row} ${line.others}`}>
                <button type="button" className={card.link} onClick={onAiTask}>
                  {aiTaskName()}
                </button>
              </div>
            ) : null}
          </PrepRows>
        ) : null}
      </div>
    </ToneCard>
  );
};

const SkillSetupCard = (props: SkillSetupCardProps) =>
  props.readOnly ? <ReadOnlySetupCard {...props} /> : <LiveSetupCard {...props} />;

export default SkillSetupCard;
