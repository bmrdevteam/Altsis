import { memoryExpiryLabel, memoryKindLabel, memorySourceLabel } from "./memorySettingsModel";

describe("Alter 기억 표시", () => {
  it("종류와 출처를 한국어로 보여 준다", () => {
    expect(memoryKindLabel("preference")).toBe("선호");
    expect(memoryKindLabel("context")).toBe("맥락");
    expect(memorySourceLabel("confirmed")).toBe("대화에서 확인");
    expect(memorySourceLabel("user")).toBe("내가 저장");
  });

  it("보관 기한을 날짜로 보여 주고, 못 읽으면 비운다", () => {
    expect(memoryExpiryLabel("2028-02-28T15:00:00.000Z")).toMatch(/^2028\.02\.(28|29)까지 보관$/);
    expect(memoryExpiryLabel(undefined)).toBe("");
    expect(memoryExpiryLabel("x")).toBe("");
  });
});
