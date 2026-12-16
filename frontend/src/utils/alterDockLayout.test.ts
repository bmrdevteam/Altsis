import { alterPanelWidth } from "./alterDockLayout";

describe("alterPanelWidth", () => {
  it("넓은 화면에서는 패널이 최대 너비로 열린다", () => {
    // 1920 화면, 사이드바 240 → 본문 1680
    expect(alterPanelWidth(1680, 1920)).toBe(720);
  });

  it("1440 노트북 화면에서는 본문 너비에 맞춰 패널 너비를 줄인다", () => {
    expect(alterPanelWidth(1200, 1440)).toBe(440);
  });

  it("본문에 여유가 없으면 기본 너비로 연다", () => {
    expect(alterPanelWidth(1040, 1280)).toBe(520);
  });

  it("사이드바를 접어 본문이 넓어지면 그만큼 넓게 연다", () => {
    expect(alterPanelWidth(1280, 1280)).toBe(520);
  });

  it("좁은 화면에서는 화면 전체를 쓴다", () => {
    expect(alterPanelWidth(390, 390)).toBe(390);
    expect(alterPanelWidth(768, 768)).toBe(768);
  });

  it("본문 너비를 모르면 화면 너비로 계산한다", () => {
    expect(alterPanelWidth(0, 1920)).toBe(720);
  });
});
