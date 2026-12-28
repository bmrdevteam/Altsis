import { type ReactNode } from "react";
import AnswerIcon, { type TAnswerIcon } from "./answerIcons";
import type { TCardTone } from "./cardTone";
import style from "./ToneCard.module.scss";

type HeadToggle = { expanded: boolean; onToggle: () => void; controls?: string };

type Props = {
  tone: TCardTone;
  icon: TAnswerIcon;
  /** 그림 자리에 아이콘 대신 놓을 것(웹 문서의 미리보기) */
  thumb?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  ariaLabel?: string;
  /** 머리 오른쪽의 단추들. 주된 단추는 하나만 둔다. */
  actions?: ReactNode;
  /** 머리를 누르면 아래가 펼쳐지는 카드(설정·작업 중) */
  toggle?: HeadToggle;
  /** 머리를 누르면 내용이 옆(좁은 화면은 전체 화면)에 열리는 카드(결과). 이름은 읽어 주는 글이다. */
  open?: { label: string; onOpen: () => void };
  /** 아이콘 둘레의 진행 고리: 0~1, 얼마나 됐는지 모르면 "busy" */
  progress?: number | "busy";
  /** 머리 글을 실시간으로 읽어 준다(작업 중) */
  live?: boolean;
  cardRef?: (el: HTMLElement | null) => void;
  children?: ReactNode;
};

/** 스킬 색을 --tone으로 정하는 클래스. 카드 밖의 칩·목록도 같은 색을 쓴다. */
export const toneClass = (tone: TCardTone) => style[tone];

/** 색 바탕의 그림 */
export const ToneIcon = ({ tone, icon, progress, small }: Pick<Props, "tone" | "icon" | "progress"> & { small?: boolean }) => (
  <span className={`${style.icon} ${style[tone]} ${small ? style.iconSmall : ""}`} aria-hidden>
    {progress === undefined ? null : (
      <span
        className={`${style.ring} ${progress === "busy" ? style.ringBusy : ""}`}
        style={{ ["--part" as string]: `${progress === "busy" ? 25 : Math.round(progress * 100)}%` }}
      />
    )}
    <AnswerIcon name={icon} size={small ? 17 : 23} />
  </span>
);

/**
 * 대화 속 카드의 하나뿐인 틀(시안 「새 Alter」): 머리 한 줄은 [그림 · 이름 · 단추]이고 단추는 늘 이름 오른쪽에 있다.
 * 고를 것·확인할 것은 그 아래 가는 선으로만 나눈 줄이다. 결과의 글은 카드에 펼치지 않고, 누르면 옆에 열린다.
 * 설정·작업 중·결과·확인·되묻기·웹 문서가 모두 이 틀을 쓰므로 크기와 간격이 서로 같다.
 */
const ToneCard = ({ tone, icon, thumb, title, sub, ariaLabel, actions, toggle, open, progress, live, cardRef, children }: Props) => {
  const text = (
    <>
      <span className={style.title}>{title}</span>
      {sub ? (
        <span className={style.sub} aria-live={live && toggle ? "polite" : undefined}>
          {sub}
          {toggle ? <AnswerIcon name={toggle.expanded ? "up" : "down"} size={16} /> : null}
        </span>
      ) : null}
    </>
  );
  return (
    <section ref={cardRef} className={`${style.card} ${style[tone]}`} aria-label={ariaLabel} data-tone={tone}>
      <div className={style.head}>
        {thumb || <ToneIcon tone={tone} icon={icon} progress={progress} />}
        {toggle ? (
          <button type="button" className={style.text} onClick={toggle.onToggle} aria-expanded={toggle.expanded} aria-controls={toggle.controls}>
            {text}
          </button>
        ) : open ? (
          <button type="button" className={`${style.text} ${style.opens}`} onClick={open.onOpen} aria-label={open.label} aria-haspopup="dialog">
            {text}
          </button>
        ) : (
          <div className={style.text} role={live ? "status" : undefined}>
            {text}
          </div>
        )}
        {actions ? <div className={style.actions}>{actions}</div> : null}
      </div>
      {children}
    </section>
  );
};

/** 끝난 카드 한 줄: 취소함·지난 카드. 더 할 일이 있으면 오른쪽에 글 단추 하나. */
export const ToneEnd = ({ tone, icon, text, action, children }: { tone: TCardTone; icon: TAnswerIcon; text: ReactNode; action?: ReactNode; children?: ReactNode }) => (
  <div className={`${style.end} ${style[tone]}`} data-tone={tone}>
    <div className={style.endLine}>
      <ToneIcon tone={tone} icon={icon} small />
      <span className={style.endText}>{text}</span>
      {action ? <span className={style.endActions}>{action}</span> : null}
    </div>
    {children}
  </div>
);

export default ToneCard;
