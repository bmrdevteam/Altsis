/** 채팅 창 머리글 아이콘(크게 보기, 전체 화면, 목록 접기). Svg 묶음에 없는 모양만 둔다. */

/** 크게 보기: 창 틀 안 화살표로 옆으로 넓히기·좁히기를 보여 준다(전체 화면의 네 모서리와 다른 모양) */
export const ExpandPanelIcon = ({ expanded = false }: { expanded?: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path
      fillRule="evenodd"
      d="M3 4h18a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm1 2v12h16V6H4z"
    />
    {expanded ? (
      <path d="M13 9l4 3-4 3v-2H7v-2h6V9z" />
    ) : (
      <path d="M11 9l-4 3 4 3v-2h6v-2h-6V9z" />
    )}
  </svg>
);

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

/** 알림 켬·끔 (끔은 종에 빗금) */
export const BellIcon = ({ off = false }: { off?: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2zm-2 1H7v-6a5 5 0 0 1 10 0v6z" />
    {off ? <path d="M3.3 2.3 21.7 20.7l-1.4 1.4L1.9 3.7z" /> : null}
  </svg>
);
