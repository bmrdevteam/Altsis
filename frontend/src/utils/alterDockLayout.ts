/**
 * Alter 옆 패널과 본문이 화면 너비를 나누는 규칙 (한 곳에서 정한다).
 *
 * 본문(#content, 사이드바를 뺀 영역)이 먼저다. 패널이 옆에 붙어도 본문은 MAIN_MIN 이상을 지킨다.
 * - 본문 옆에 PANEL_MIN 이상 남으면 패널이 옆에 붙고(docked), 남는 만큼(최대 PANEL_MAX) 넓어진다.
 * - 그만큼 남지 않으면 패널은 본문 위에 떠서(overlay) 본문 너비를 줄이지 않는다.
 *   좁은 화면(태블릿·휴대폰)에서는 화면 전체를 쓴다.
 *
 * 전에는 패널이 늘 720px을 차지하고 본문이 그만큼 비켜서, 1440px 노트북 화면에서 본문이 480px로 줄어
 * 캘린더 제목이 한 글자씩 세로로 쌓였다(#965 뒤 회귀).
 */
export const ALTER_DOCK = {
  /** 패널이 옆에 붙어도 본문이 지키는 최소 너비 */
  mainMin: 760,
  /** 옆에 붙을 때 패널의 최소 너비 */
  panelMin: 400,
  /** 옆에 붙을 때 패널의 최대 너비 */
  panelMax: 720,
  /** 위에 뜰 때 패널 너비 */
  overlayWidth: 520,
  /** 이보다 좁은 화면에서는 패널이 화면 전체를 쓴다 */
  fullWidthBelow: 800,
} as const;

export type TAlterDockLayout = {
  /** true면 본문이 패널 너비만큼 비킨다 */
  docked: boolean;
  /** 패널 너비(px) */
  panelWidth: number;
};

export function alterDockLayout(
  contentWidth: number,
  viewportWidth: number
): TAlterDockLayout {
  const viewport = Math.max(0, Math.floor(viewportWidth || 0));
  const content = Math.max(0, Math.floor(contentWidth || viewport));
  if (viewport < ALTER_DOCK.fullWidthBelow) {
    return { docked: false, panelWidth: viewport };
  }
  const room = content - ALTER_DOCK.mainMin;
  if (room >= ALTER_DOCK.panelMin) {
    return { docked: true, panelWidth: Math.min(ALTER_DOCK.panelMax, room) };
  }
  return {
    docked: false,
    panelWidth: Math.min(ALTER_DOCK.overlayWidth, viewport),
  };
}
