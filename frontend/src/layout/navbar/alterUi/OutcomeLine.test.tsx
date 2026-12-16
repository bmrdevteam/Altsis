import { outcomeLineText } from "./OutcomeLine";

describe("턴 결과 상태 줄", () => {
  it("카드를 누르기 전이면 아직 저장하지 않았다고 쓴다", () => {
    expect(outcomeLineText({ state: "pending", card: "글쓰기" }, true)).toBe("아직 저장하지 않았어요. 「글쓰기 진행」을 누르면 반영돼요.");
    expect(outcomeLineText({ state: "pending" }, true)).toContain("카드를 누르면");
  });
  it("카드를 누른 뒤와 읽기 턴은 그리지 않는다", () => {
    expect(outcomeLineText({ state: "pending", card: "글쓰기" }, false)).toBe("");
    expect(outcomeLineText({ state: "read" }, false)).toBe("");
    expect(outcomeLineText(null, false)).toBe("");
  });
  it("쓰기를 시도했지만 카드가 없으면 저장한 것이 없다고 쓴다", () => {
    expect(outcomeLineText({ state: "unsaved" }, false)).toBe("이번 요청으로 저장한 것은 없어요.");
  });
});
