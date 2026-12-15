/** 채팅 창 머리글 아이콘(전체 화면, 목록 접기). Svg 묶음에 없는 모양만 둔다. */

export const FullscreenIcon = ({ active = false }: { active?: boolean }) =>
  active ? (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8 3v3a2 2 0 0 1-2 2H3v2h3a4 4 0 0 0 4-4V3H8zm8 0h-2v3a4 4 0 0 0 4 4h3V8h-3a2 2 0 0 1-2-2V3zM3 16h3a2 2 0 0 1 2 2v3h2v-3a4 4 0 0 0-4-4H3v2zm15-2a4 4 0 0 0-4 4v3h2v-3a2 2 0 0 1 2-2h3v-2h-3z" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M3 3h7v2H5v5H3V3zm11 0h7v7h-2V5h-5V3zM3 14h2v5h5v2H3v-7zm16 0h2v7h-7v-2h5v-5z" />
    </svg>
  );

/** 왼쪽 목록 접기·펼치기 */
export const SidebarIcon = ({ collapsed = false }: { collapsed?: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm0 2v12h4V6H4zm6 0v12h10V6H10z" />
    {collapsed ? (
      <path d="M13 9l3 3-3 3v-6z" />
    ) : (
      <path d="M16 9l-3 3 3 3V9z" />
    )}
  </svg>
);
