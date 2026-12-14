import { ALTER_DOCK, alterDockLayout } from "./alterDockLayout";

describe("alterDockLayout", () => {
  it("넓은 화면에서는 패널이 최대 너비로 옆에 붙는다", () => {
    // 1920 화면, 사이드바 240 → 본문 1680
    expect(alterDockLayout(1680, 1920)).toEqual({ docked: true, panelWidth: 720 });
  });

  it("1440 노트북 화면에서는 본문 최소 너비를 지키고 남는 만큼만 패널이 넓어진다", () => {
    // 전에는 패널 720 → 본문 480으로 줄어 캘린더 제목이 세로로 쌓였다
    const layout = alterDockLayout(1200, 1440);
    expect(layout).toEqual({ docked: true, panelWidth: 440 });
    expect(1200 - layout.panelWidth).toBeGreaterThanOrEqual(ALTER_DOCK.mainMin);
  });

  it("본문 옆에 패널 최소 너비만큼 남지 않으면 패널이 위에 떠서 본문을 줄이지 않는다", () => {
    expect(alterDockLayout(1040, 1280)).toEqual({ docked: false, panelWidth: 520 });
  });

  it("사이드바를 접어 본문이 넓어지면 옆에 붙는다", () => {
    expect(alterDockLayout(1280, 1280)).toEqual({ docked: true, panelWidth: 520 });
  });

  it("좁은 화면에서는 화면 전체를 쓴다", () => {
    expect(alterDockLayout(390, 390)).toEqual({ docked: false, panelWidth: 390 });
    expect(alterDockLayout(768, 768)).toEqual({ docked: false, panelWidth: 768 });
  });

  it("본문 너비를 모르면 화면 너비로 계산한다", () => {
    expect(alterDockLayout(0, 1920)).toEqual({ docked: true, panelWidth: 720 });
  });
});
