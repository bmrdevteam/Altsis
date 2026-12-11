import { memoryKindLabel, memorySourceLabel } from "./memorySettingsModel";

describe("Alter 기억 표시", () => {
  it("종류와 출처를 한국어로 보여 준다", () => {
    expect(memoryKindLabel("preference")).toBe("선호");
    expect(memoryKindLabel("context")).toBe("맥락");
    expect(memorySourceLabel("confirmed")).toBe("대화에서 확인해 저장");
    expect(memorySourceLabel("user")).toBe("직접 입력");
  });
});
