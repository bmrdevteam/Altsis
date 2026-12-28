import { useId } from "react";

/**
 * 대화 모드의 그림. Alter 별(AlterStarIcon)과 같은 색과 별 모양으로 그린다:
 * 챗봇은 말풍선 속의 별 하나(묻고 답하기), 에이전트는 별 셋(여러 일을 이어서 하기).
 * 단추에 놓는 그림이라 움직이지 않는다.
 */
const SHAPES = {
  chat: ["M20 3H4a2 2 0 0 0-2 2v17l4-4h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm0 13H5.17L4 17.17V5h16v11z", "M12 5.9l1.45 3.15L16.6 10.5l-3.15 1.45L12 15.1l-1.45-3.15L7.4 10.5l3.15-1.45z"],
  agent: ["M11.5 9.5 9 4 6.5 9.5 1 12l5.5 2.5L9 20l2.5-5.5L17 12l-5.5-2.5z", "M19 9l1.25-2.75L23 5l-2.75-1.25L19 1l-1.25 2.75L15 5l2.75 1.25L19 9z", "M19 15l-1.25 2.75L15 19l2.75 1.25L19 23l1.25-2.75L23 19l-2.75-1.25L19 15z"],
};

const ModeIcon = ({ mode, size = 18 }: { mode: string; size?: number }) => {
  const id = `alter-mode-${useId().replace(/:/g, "")}`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ flex: "none" }} aria-hidden focusable="false">
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="2" y1="4" x2="22" y2="20">
          <stop offset="0%" stopColor="var(--alter-brand-4)" />
          <stop offset="55%" stopColor="var(--alter-brand-2)" />
          <stop offset="100%" stopColor="var(--alter-brand-3)" />
        </linearGradient>
      </defs>
      {/* 전역 svg 규칙이 fill 속성을 덮어 style로 준다 */}
      {SHAPES[mode === "agent" ? "agent" : "chat"].map((d) => (
        <path key={d} d={d} style={{ fill: `url(#${id})` }} />
      ))}
    </svg>
  );
};

export default ModeIcon;
