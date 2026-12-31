import { outcomeLineText } from "./OutcomeLine";

describe("턴 결과 상태 줄", () => {
  it("쓰기를 시도했지만 카드가 없으면 저장한 것이 없다고 쓴다", () => {
    expect(outcomeLineText({ state: "unsaved" })).toBe("이번 요청으로 저장한 것은 없어요.");
  });
  it("쓰다가 멈춘 답은 다시 열어도 멈췄다고 쓴다", () => {
    expect(outcomeLineText({ state: "stopped" })).toBe("생성을 중단했습니다.");
  });
  it("그 밖에는 그리지 않는다(저장 전이라는 것은 확인 카드가 말한다)", () => {
    expect(outcomeLineText({ state: "pending", card: "글쓰기" })).toBe("");
    expect(outcomeLineText({ state: "read" })).toBe("");
    expect(outcomeLineText(null)).toBe("");
  });
});
