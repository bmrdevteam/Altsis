import { ReactNode } from "react";
import AlterStarIcon from "../AlterStarIcon";
import type { AlterStarState } from "./starState";
import style from "../Alter.module.scss";

export type AlterCardTone = "setup" | "confirm" | "progress" | "result";
/** 쓰기 확인 카드(후속 F7)의 confirmationCardState와 1:1로 맞춘다 */
export type AlterCardStatus = "live" | "done" | "cancelled" | "expired";

type Props = {
  tone: AlterCardTone;
  title: ReactNode;
  ariaLabel: string;
  starState?: AlterStarState;
  /** 제목 옆에 붙는 짧은 상태 칩 (예: 「시작함」) */
  badge?: ReactNode;
  summary?: ReactNode;
  children?: ReactNode;
  /** status가 live일 때만 그린다 */
  actions?: ReactNode;
  status?: AlterCardStatus;
  /** 스킬 톤 클래스 (Alter.module.scss skillTone*) */
  toneClassName?: string;
  /** 카드 요소가 필요한 호출자용 (scrollIntoView 등) */
  sectionRef?: (el: HTMLElement | null) => void;
};

/**
 * Alter 대화 속 카드의 공용 틀: 설정 확인, (후속) 쓰기 확인, 진행 타임라인, 결과.
 * 살아 있는 카드는 `<section aria-label>`, 끝난 카드는 `<div role="group" aria-label>`로 그리고
 * (data-tone, data-status 포함) 끝난 카드에는 버튼을 두지 않는다.
 */
const AlterCard = ({
  tone,
  title,
  ariaLabel,
  starState = "idle",
  badge,
  summary,
  children,
  actions,
  status = "live",
  toneClassName,
  sectionRef,
}: Props) => {
  // 살아 있는 카드만 영역(section)으로 두고, 끝난 기록 카드는 그룹으로 낮춘다
  const Tag = status === "live" ? "section" : "div";
  return (
    <Tag
      ref={sectionRef}
      className={style.alterCard}
      role={status === "live" ? undefined : "group"}
      aria-label={ariaLabel}
      data-tone={tone}
      data-status={status}
    >
      {/* 새 디자인의 왼쪽 톤 막대. 색은 스킬 톤(skillTone*)의 글자색을 따른다 */}
      <span
        className={[style.alterCardToneBar, toneClassName]
          .filter(Boolean)
          .join(" ")}
        aria-hidden
      />
      <div className={style.alterCardHead}>
        <span className={style.alterCardStar}>
          <AlterStarIcon size={16} state={starState} />
        </span>
        <span className={style.alterCardTitle}>{title}</span>
        {badge ? <span className={style.alterCardBadge}>{badge}</span> : null}
      </div>
      {summary}
      {children}
      {status === "live" && actions ? (
        <div className={style.alterCardActions}>{actions}</div>
      ) : null}
    </Tag>
  );
};

export default AlterCard;
