/**
 * Alter 옆 패널 너비 규칙 (한 곳에서 정한다).
 *
 * 패널은 늘 본문 위에 뜬다. 본문(#content, 사이드바를 뺀 영역)과 상단바를 왼쪽으로 밀거나 좁히지 않는다.
 * 너비만 본문 너비로 정한다.
 * - 본문이 MAIN_MIN을 남기고도 PANEL_MIN 이상 여유가 있으면 그만큼(최대 PANEL_MAX) 넓어진다.
 * - 그만큼 여유가 없으면 OVERLAY_WIDTH를 쓴다.
 * - 좁은 화면(태블릿·휴대폰)에서는 화면 전체를 쓴다.
 *
 * 전에는 넓은 화면에서 패널이 본문 옆에 붙고 본문과 상단바가 패널 자리만큼 비켜 앉아(#965),
 * Alter를 열 때마다 화면이 왼쪽으로 밀리고 보던 문서가 잘렸다.
 */
export const ALTER_DOCK = {
  /** 패널 너비를 정할 때 본문에 남겨 두는 너비 */
  mainMin: 760,
  /** 넓게 열 때 패널의 최소 너비 */
  panelMin: 400,
  /** 넓게 열 때 패널의 최대 너비 */
  panelMax: 720,
  /** 본문에 여유가 없을 때 패널 너비 */
  overlayWidth: 520,
  /** 이보다 좁은 화면에서는 패널이 화면 전체를 쓴다 */
  fullWidthBelow: 800,
} as const;

/** Alter 옆 패널 너비(px) */
export function alterPanelWidth(
  contentWidth: number,
  viewportWidth: number,
): number {
  const viewport = Math.max(0, Math.floor(viewportWidth || 0));
  const content = Math.max(0, Math.floor(contentWidth || viewport));
  if (viewport < ALTER_DOCK.fullWidthBelow) return viewport;
  const room = content - ALTER_DOCK.mainMin;
  if (room >= ALTER_DOCK.panelMin) return Math.min(ALTER_DOCK.panelMax, room);
  return Math.min(ALTER_DOCK.overlayWidth, viewport);
}
