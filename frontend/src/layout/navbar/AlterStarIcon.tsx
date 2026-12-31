import { useId } from "react";
import usePrefersReducedMotion from "hooks/usePrefersReducedMotion";
import type { AlterStarState } from "./alterUi/starState";
import style from "./Alter.module.scss";

type Props = {
  size?: number;
  /** 대기 / 작업 중 / 답변 직후 */
  state?: AlterStarState;
  /** @deprecated `state="working"`과 같다 (호환용) */
  working?: boolean;
};

const STATE_CLASS: Record<AlterStarState, string | undefined> = {
  idle: undefined,
  working: style.iconStarWorking,
  answer: style.iconStarAnswer,
  thinking: style.iconStarThinking,
};

/**
 * Alter 별 로고. 작업 중이면 별이 차례로 커지며 돌고, 답변 직후에는 한 번만 커진다.
 * 「동작 줄이기」가 켜져 있으면 그라데이션 흐름(<animate>)과 CSS 애니메이션을 모두 끈다.
 */
const AlterStarIcon = ({ size = 20, state, working = false }: Props) => {
  const rawId = useId();
  const gradId = `alter-star-${rawId.replace(/:/g, "")}`;
  const reduceMotion = usePrefersReducedMotion();
  const resolved: AlterStarState = state ?? (working ? "working" : "idle");
  // 상태 클래스의 CSS 애니메이션은 Alter.module.scss의 reduced-motion 블록이 끈다
  const className = [style.iconStarSvg, STATE_CLASS[resolved]]
    .filter(Boolean)
    .join(" ");

  return (
    <svg
      className={className}
      data-state={resolved}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
    >
      <defs>
        {/* userSpaceOnUse + 넓은 범위로 기존 background-position 시프트와 비슷한 흐름 */}
        <linearGradient
          id={gradId}
          gradientUnits="userSpaceOnUse"
          x1="-6"
          y1="4"
          x2="30"
          y2="20"
        >
          {!reduceMotion && (
            <>
              <animate
                attributeName="x1"
                values="-6;18;-6"
                dur="3.6s"
                repeatCount="indefinite"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
              />
              <animate
                attributeName="y1"
                values="4;10;4"
                dur="3.6s"
                repeatCount="indefinite"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
              />
              <animate
                attributeName="x2"
                values="30;54;30"
                dur="3.6s"
                repeatCount="indefinite"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
              />
              <animate
                attributeName="y2"
                values="20;14;20"
                dur="3.6s"
                repeatCount="indefinite"
                calcMode="spline"
                keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
              />
            </>
          )}
          <stop offset="0%" stopColor="var(--alter-brand-1, #c4b5fd)" />
          <stop offset="25%" stopColor="var(--alter-brand-2, #60a5fa)" />
          <stop offset="50%" stopColor="var(--alter-brand-3, #2dd4bf)" />
          <stop offset="75%" stopColor="var(--alter-brand-4, #818cf8)" />
          <stop offset="100%" stopColor="var(--alter-brand-1, #c4b5fd)" />
        </linearGradient>
      </defs>
      {/* 큰 별 → 작은 위 → 작은 아래 */}
      <path
        className={style.starPart}
        style={{ ["--i" as string]: 0 }}
        fill={`url(#${gradId})`}
        d="M11.5 9.5 9 4 6.5 9.5 1 12l5.5 2.5L9 20l2.5-5.5L17 12l-5.5-2.5z"
      />
      <path
        className={style.starPart}
        style={{ ["--i" as string]: 1 }}
        fill={`url(#${gradId})`}
        d="M19 9l1.25-2.75L23 5l-2.75-1.25L19 1l-1.25 2.75L15 5l2.75 1.25L19 9z"
      />
      <path
        className={style.starPart}
        style={{ ["--i" as string]: 2 }}
        fill={`url(#${gradId})`}
        d="M19 15l-1.25 2.75L15 19l2.75 1.25L19 23l1.25-2.75L23 19l-2.75-1.25L19 15z"
      />
    </svg>
  );
};

export default AlterStarIcon;
